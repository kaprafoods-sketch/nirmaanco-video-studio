// MCP tools for Nirmaanco Video Studio — one server, two transports.
// - stdio:  mcp/server.ts  (local use, `npm run mcp:stdio`)
// - HTTP:   app/api/mcp/route.ts (hosted, Streamable HTTP transport)
// Both build the same McpServer from createStudioServer() here, so the
// tool list can never drift between transports.
//
// Scope: studio-internal only, same as the web UI. The server never
// publishes, schedules, or posts anything — it only makes scripts, preview
// frames, and renders. The customer posts the finished MP4 themselves.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { NICHE_NAMES, NICHES, suggestQuestions } from "./niches";
import { THEMES, getTheme } from "./themes";
import { validateScript, type Script } from "./script";
import { generateScript } from "./generate";
import { getJob, publicJob } from "./jobs";
import { getBlobJob } from "./blob-jobs";
import { startRenderJob } from "./render-job";
import {
  renderStillFrame,
  reviewFrames,
  defaultStillPath,
  renderCapability,
  RenderError,
} from "./render";

const text = (obj: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }],
});

const scriptSchema = z.object({
  question: z.string(),
  answer: z.string().optional(),
  beats: z.array(
    z.object({
      id: z.enum(["opening", "build", "reaction", "answer", "end"]),
      label: z.string().optional(),
      from: z.number(),
      to: z.number(),
      text: z.string(),
    })
  ),
});

export function createStudioServer(): McpServer {
  const server = new McpServer({
    name: "nirmaanco-video-studio",
    version: "0.4.0",
  });

  server.tool(
    "list_niches",
    "List the niches a cartoon short can be about (tech, finance, health, education, business, science, space…).",
    {},
    async () => text({ niches: NICHE_NAMES })
  );

  server.tool(
    "suggest_questions",
    "Suggest video questions for a niche. Returns 3 at a time; pass offset to rotate to the next batch.",
    {
      niche: z.string().describe("One of the niches from list_niches."),
      offset: z.number().int().min(0).optional().describe("Rotation offset, default 0."),
    },
    async ({ niche, offset }) => {
      if (!NICHES[niche]) {
        throw new Error(`Unknown niche "${niche}". Call list_niches first.`);
      }
      return text({ niche, questions: suggestQuestions(niche, offset ?? 0) });
    }
  );

  server.tool(
    "generate_script",
    "Generate a 5-beat cartoon-short script (Opening / Build / Reaction / Answer / End) for one question. The Opening hook follows the viral-hooks rules (Four Hook Killers, under 10 words, you/your framing, A-vs-B contrast) and the response includes a hook rating (score 0–4, good/bad verdict). No key needed — the server generates with its own key. You may still pass your own Anthropic API key (apiKey) to use Claude instead.",
    {
      question: z.string().describe("The one question the video answers."),
      duration: z.number().int().optional().describe("19, 30 or 45 seconds. Default 30."),
      apiKey: z.string().optional().describe("Optional: your own Anthropic API key (sk-ant-…) to generate with Claude instead of the server default."),
    },
    async ({ question, duration, apiKey }) => {
      const { script, hookRating, provider } = await generateScript({
        question,
        duration: duration ?? 30,
        apiKey,
      });
      return text({ script, hookRating, provider });
    }
  );

  server.tool(
    "list_themes",
    "List the 6 cartoon themes. A theme is a pure look — the script never changes when the theme changes. Theme is picked only AFTER the script is ready.",
    {},
    async () =>
      text({
        themes: THEMES.map((t) => ({
          id: t.id,
          name: t.name,
          tagline: t.tagline,
          bg: t.bg,
          accent: t.accent,
        })),
      })
  );

  server.tool(
    "start_render",
    "Start rendering a 1080×1920, 30fps MP4 (word-by-word captions, no baked audio) from a 5-beat script + theme. Returns a jobId — poll get_job_status. Locally it renders at once. On the hosted server the job is queued for the VM render worker, which picks up jobs every few minutes — expect 5–8 minutes total there. Only on a server with neither local Chrome nor the Blob queue configured does it fail fast with the local render command.",
    {
      script: scriptSchema.describe("The 5-beat script object from generate_script."),
      themeId: z.string().describe("One of the theme ids from list_themes."),
      duration: z.number().int().optional().describe("19, 30 or 45. Default 30."),
    },
    async ({ script, themeId, duration }) => {
      const checked = validateScript(script as unknown);
      if (!checked.ok) throw new Error(checked.error);
      const theme = getTheme(themeId);
      if (!theme) throw new Error(`Unknown theme "${themeId}". Call list_themes first.`);
      const started = await startRenderJob(checked.script, theme, duration ?? 30);
      if (!started.ok) {
        throw new Error(`${started.error}\n${started.hint}`);
      }
      return text({
        jobId: started.job.id,
        status: started.job.status,
        via: started.job.via,
        note:
          started.job.via === "worker"
            ? "Queued for the VM render worker — it picks up jobs every few minutes. Poll get_job_status; when status is ready, call get_download_url."
            : "Poll get_job_status with this jobId. When status is ready, call get_download_url.",
      });
    }
  );

  server.tool(
    "get_job_status",
    "Check a render job's status (queued / rendering / ready / failed) and progress.",
    { jobId: z.string() },
    async ({ jobId }) => {
      const job = getJob(jobId);
      if (job) return text(publicJob(job));
      const blobJob = await getBlobJob(jobId);
      if (blobJob) return text(publicJob(blobJob));
      throw new Error(
        `No job "${jobId}" on this server. Render jobs live in one server process or in the Blob queue — on serverless deployments only the Blob queue survives between requests.`
      );
    }
  );

  server.tool(
    "get_download_url",
    "Get the MP4 download URL for a finished render job. Only works when get_job_status says ready.",
    { jobId: z.string() },
    async ({ jobId }) => {
      const job = getJob(jobId);
      if (job) {
        if (job.status !== "ready") {
          throw new Error(`Job is ${job.status}, not ready. Poll get_job_status first.`);
        }
        return text({
          jobId,
          downloadUrl: `/api/jobs/${jobId}/download`,
          note: "Same origin as the MCP server URL. 1080×1920 MP4, no audio.",
        });
      }
      const blobJob = await getBlobJob(jobId);
      if (!blobJob) throw new Error(`No job "${jobId}" on this server.`);
      if (blobJob.status !== "ready" || !blobJob.downloadUrl) {
        throw new Error(`Job is ${blobJob.status}, not ready. Poll get_job_status first.`);
      }
      return text({
        jobId,
        downloadUrl: blobJob.downloadUrl,
        note: "Public Blob URL for the finished MP4. 1080×1920, no audio.",
      });
    }
  );

  server.tool(
    "preview_frames",
    "Render the 2–3 review frames for a 5-beat script + theme (frame 1, mid-hook 1.5s, answer beat 13s) as JPEGs, so the user can check the look before rendering the full video. Returns same-origin URLs. On a server that cannot render (e.g. Vercel serverless: no Chrome, no Lambda) this fails fast with the local render command instead of hanging. Frames live in one server process — on serverless they may not persist between requests.",
    {
      script: scriptSchema.describe("The 5-beat script object from generate_script."),
      themeId: z.string().describe("One of the theme ids from list_themes."),
      duration: z.number().int().optional().describe("19, 30 or 45. Default 30."),
    },
    async ({ script, themeId, duration }) => {
      const checked = validateScript(script as unknown);
      if (!checked.ok) throw new Error(checked.error);
      const theme = getTheme(themeId);
      if (!theme) throw new Error(`Unknown theme "${themeId}". Call list_themes first.`);
      const dur = duration ?? 30;
      const cap = await renderCapability();
      if (cap.mode === "none") {
        throw new Error(
          "This server cannot render preview frames — no Chrome here, and no Remotion Lambda function is configured.\n" +
            "Preview frames render locally:\n" +
            "  npm run dev   (then open the Review step — stills render on your machine)\n" +
            "Or set up Remotion Lambda: npm run lambda:deploy — see README."
        );
      }
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const frames = reviewFrames(dur);
      const stills = [];
      for (let i = 0; i < frames.length; i++) {
        const outPath = defaultStillPath(id, i);
        try {
          await renderStillFrame({
            script: checked.script,
            theme,
            frame: frames[i].frame,
            duration: dur,
            outPath,
          });
        } catch (e) {
          if (e instanceof RenderError) {
            throw new Error(`${e.message}\n${e.hint ?? ""}`);
          }
          throw e;
        }
        stills.push({ ...frames[i], url: `/api/stills/${id}/${i}` });
      }
      return text({
        stills,
        note: "Same origin as the MCP server URL. Stills only — not a video render.",
      });
    }
  );

  return server;
}

export type { Script };
