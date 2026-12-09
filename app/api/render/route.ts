import { NextResponse } from "next/server";
import { validateScript } from "@/lib/script";
import { getTheme } from "@/lib/themes";
import { startRenderJob } from "@/lib/render-job";

export const runtime = "nodejs";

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
 * it renders via AWS. The job logic lives in lib/render-job.ts (shared
 * with the MCP start_render tool).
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

  const started = await startRenderJob(checked.script, theme, duration);
  if (!started.ok) {
    return NextResponse.json({ error: started.error, hint: started.hint }, { status: 501 });
  }
  return NextResponse.json({ jobId: started.job.id, status: started.job.status });
}
