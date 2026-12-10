import { NextResponse } from "next/server";
import { generateScript, NOT_CONFIGURED_ERROR } from "@/lib/generate";

export const runtime = "nodejs";

/**
 * POST /api/generate-script
 * Body: { question: string, apiKey?: string, duration?: number }
 *
 * NO key needed from the customer. The server generates with its own key:
 * GEMINI_API_KEY env var by default, ANTHROPIC_API_KEY env var if set
 * (preferred then). A caller may still pass their own Anthropic key
 * (apiKey) to use Claude — kept for existing clients. The key, whoever's
 * it is, is used for this one request only — never stored, never logged,
 * never written to disk. No server key configured yet → 503, and the
 * customer is never asked for a key (paste-your-own-script stays as the
 * no-key alternative). Generation lives in lib/generate.ts (router) with
 * providers in lib/claude.ts / lib/gemini.ts.
 */
export async function POST(req: Request) {
  let body: { question?: unknown; apiKey?: unknown; duration?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  const duration =
    typeof body.duration === "number" && [19, 30, 45].includes(body.duration)
      ? body.duration
      : 30;
  const apiKey = typeof body.apiKey === "string" ? body.apiKey : undefined;

  try {
    const { script, hookRating, provider } = await generateScript({
      question,
      duration,
      apiKey,
    });
    return NextResponse.json({ script, hookRating, provider });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Script generation failed.";
    const status = /rejected the key/i.test(message)
      ? 401
      : message === NOT_CONFIGURED_ERROR
        ? 503
        : /No .* API key/i.test(message)
          ? 400
          : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
