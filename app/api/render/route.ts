import { NextResponse } from "next/server";
import { validateScript } from "@/lib/script";
import { getTheme } from "@/lib/themes";
import { createJob, updateJob } from "@/lib/jobs";
import { renderToFile, renderCapability, defaultOutPath, RenderError } from "@/lib/render";

export const runtime = "nodejs";

/** Shown when this server cannot render at all (e.g. Vercel serverless). */
const CANNOT_RENDER_HINT =
  "Render locally instead:\n" +
  "  git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio\n" +
  "  npm install && npm run render -- --script <your-script.json> --theme <theme-id> --out out/video.mp4\n" +
  "Or set up Remotion Lambda (needs your AWS account): npm run lambda:deploy — see README.";

/**
 * POST /api/render
 * Body: { script, themeId, duration }
 * Creates a render job and returns { jobId } immediately. The job runs in
 * the background; the browser polls GET /api/jobs/[id].
 *
 * Honest limits: on Vercel serverless there is no Chrome and the function
 * limit is 10s, so the route refuses FAST (501 + the local command) instead
 * of creating a job that can never complete or be polled — serverless
 * invocations do not share the in-memory job store. On a machine with
 * Chrome (local dev) it renders for real. With a Lambda function configured
 * it renders via AWS.
 */
export async function POST(req: Request) {
  let body: { script?: unknown; themeId?: unknown; duration?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const checked = validateScript(body.script);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }
  const theme = typeof body.themeId === "string" ? getTheme(body.themeId) : undefined;
  if (!theme) {
    return NextResponse.json({ error: "Unknown theme. Pick one of the 6 themes." }, { status: 400 });
  }
  const duration =
    typeof body.duration === "number" && [19, 30, 45].includes(body.duration)
      ? body.duration
      : 30;

  // Fail FAST when this server cannot render at all. Do not create a job:
  // on serverless the job would be invisible to later polls (no shared
  // job store) and could never complete (no Chrome, 10s limit).
  const cap = await renderCapability();
  if (cap.mode === "none") {
    return NextResponse.json(
      {
        error:
          "This server cannot render video — no Chrome/Chromium executable here, and no Remotion Lambda function is configured.",
        hint: CANNOT_RENDER_HINT,
      },
      { status: 501 }
    );
  }

  const job = createJob(checked.script, theme, duration);

  // Fire-and-forget: the route returns at once, the job updates itself.
  void runRender(job.id).catch((e: unknown) => {
    updateJob(job.id, {
      status: "failed",
      message: "Render failed.",
      error: e instanceof Error ? e.message : "Unknown render error.",
    });
  });

  return NextResponse.json({ jobId: job.id, status: job.status });
}

async function runRender(jobId: string): Promise<void> {
  const { getJob } = await import("@/lib/jobs");
  const job = getJob(jobId);
  if (!job) return;

  // Fail fast when this server cannot render at all.
  const cap = await renderCapability();
  if (cap.mode === "none") {
    updateJob(jobId, {
      status: "failed",
      progress: 0,
      message: "This server cannot render video.",
      error: "No Chrome/Chromium executable on this server, and no Remotion Lambda function is configured.",
      hint:
        "Render locally instead:\n" +
        "  git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio\n" +
        "  npm install && npm run render -- --script <your-script.json> --theme <theme-id> --out out/video.mp4\n" +
        "Or set up Remotion Lambda (needs your AWS account): npm run lambda:deploy — see README.",
    });
    return;
  }

  updateJob(jobId, { status: "rendering", progress: 0.02, message: `Rendering via ${cap.mode}…` });
  const outPath = defaultOutPath(jobId);
  try {
    await renderToFile({
      script: job.script,
      theme: job.theme,
      duration: job.duration,
      outPath,
      onProgress: (progress, message) =>
        updateJob(jobId, { progress, message }),
    });
    updateJob(jobId, {
      status: "ready",
      progress: 1,
      message: "Your video is ready — 1080×1920, 30fps, no baked audio.",
      outputPath: outPath,
    });
  } catch (e) {
    if (e instanceof RenderError) {
      updateJob(jobId, { status: "failed", message: "Render failed.", error: e.message, hint: e.hint });
    } else {
      updateJob(jobId, {
        status: "failed",
        message: "Render failed.",
        error: e instanceof Error ? e.message : "Unknown render error.",
      });
    }
  }
}
