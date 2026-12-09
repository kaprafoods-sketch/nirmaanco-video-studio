import { NextResponse } from "next/server";
import { validateScript } from "@/lib/script";
import { getTheme } from "@/lib/themes";
import {
  renderStillFrame,
  reviewFrames,
  defaultStillPath,
  renderCapability,
  RenderError,
} from "@/lib/render";

export const runtime = "nodejs";

/**
 * POST /api/stills
 * Body: { script, themeId, duration }
 * Renders 2–3 preview frames (frame 1, mid-hook 1.5s, answer-beat 13s) as
 * JPEGs for the Review step. This is NOT a full video render — stills only.
 * Returns { stills: [{ label, frame, atSeconds, url }] }.
 * On a server that cannot render (e.g. Vercel serverless) it fails fast
 * with 501 + the local command, like /api/render.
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
    return NextResponse.json({ error: "Unknown theme." }, { status: 400 });
  }
  const duration =
    typeof body.duration === "number" && [19, 30, 45].includes(body.duration)
      ? body.duration
      : 30;

  const cap = await renderCapability();
  if (cap.mode === "none") {
    return NextResponse.json(
      {
        error: "This server cannot render preview frames — no Chrome here, and no Remotion Lambda function is configured.",
        hint:
          "Preview frames render locally:\n" +
          "  npm run dev   (then open the Review step — stills render on your machine)\n" +
          "Or set up Remotion Lambda: npm run lambda:deploy — see README.",
      },
      { status: 501 }
    );
  }

  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const frames = reviewFrames(duration);
  try {
    const stills = [];
    for (let i = 0; i < frames.length; i++) {
      const outPath = defaultStillPath(id, i);
      await renderStillFrame({
        script: checked.script,
        theme,
        frame: frames[i].frame,
        duration,
        outPath,
      });
      stills.push({ ...frames[i], url: `/api/stills/${id}/${i}` });
    }
    return NextResponse.json({ stills });
  } catch (e) {
    if (e instanceof RenderError) {
      return NextResponse.json({ error: e.message, hint: e.hint }, { status: 501 });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Still render failed." },
      { status: 500 }
    );
  }
}
