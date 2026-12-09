// Shared render-job starter — used by POST /api/render and by the MCP
// start_render tool. Same honest limits as the route: on a server that
// cannot render (no Chrome, no Lambda) it refuses FAST with the local
// command instead of creating a job that can never complete.

import { createJob, getJob, updateJob, type Job } from "./jobs";
import { blobConfigured, enqueueBlobJob } from "./blob-jobs";
import {
  renderToFile,
  renderCapability,
  defaultOutPath,
  RenderError,
  LOCAL_RENDER_HINT,
} from "./render";
import type { Script } from "./script";
import type { Theme } from "./themes";

export async function startRenderJob(
  script: Script,
  theme: Theme,
  duration: number
): Promise<{ ok: true; job: Job } | { ok: false; error: string; hint: string }> {
  const cap = await renderCapability();
  if (cap.mode === "none") {
    // NEW: when Blob is configured, queue for the VM render worker instead
    // of refusing. The worker polls the Blob queue every few minutes,
    // renders with local Chrome, and reports back through /api/worker/job.
    // Without Blob configured, keep the old fast refusal.
    if (blobConfigured()) {
      const job = createJob(script, theme, duration);
      job.via = "worker";
      job.message = "Queued — the render worker picks up jobs every few minutes.";
      await enqueueBlobJob(job);
      return { ok: true, job };
    }
    return {
      ok: false,
      error:
        "This server cannot render video — no Chrome/Chromium executable here, and no Remotion Lambda function is configured.",
      hint: LOCAL_RENDER_HINT,
    };
  }
  const job = createJob(script, theme, duration);
  job.via = cap.mode;
  void runRender(job.id).catch((e: unknown) => {
    updateJob(job.id, {
      status: "failed",
      message: "Render failed.",
      error: e instanceof Error ? e.message : "Unknown render error.",
    });
  });
  return { ok: true, job };
}

async function runRender(jobId: string): Promise<void> {
  const job = getJob(jobId);
  if (!job) return;

  const cap = await renderCapability();
  if (cap.mode === "none") {
    updateJob(jobId, {
      status: "failed",
      progress: 0,
      message: "This server cannot render video.",
      error:
        "No Chrome/Chromium executable on this server, and no Remotion Lambda function is configured.",
      hint: LOCAL_RENDER_HINT,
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
      onProgress: (progress, message) => updateJob(jobId, { progress, message }),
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
