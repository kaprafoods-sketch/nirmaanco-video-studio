import { NextResponse } from "next/server";
import { generateScriptWithClaude } from "@/lib/claude";

export const runtime = "nodejs";

/**
 * POST /api/generate-script
 * Body: { question: string, apiKey?: string, duration?: number }
 *
 * BYOAI: the caller pastes their OWN Anthropic key. The key is used for this
 * one request only — it is never stored, never logged, never written to disk.
 * A server-side ANTHROPIC_API_KEY env var is an optional fallback for the
 * owner testing the app. No key at all → 400 with a clear message.
 * The generation itself lives in lib/claude.ts (shared with the MCP tool).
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
    const { script, hookRating } = await generateScriptWithClaude({
      question,
      duration,
      apiKey,
    });
    return NextResponse.json({ script, hookRating });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Script generation failed.";
    const status = /rejected the key/i.test(message)
      ? 401
      : /No Anthropic API key/i.test(message)
        ? 400
        : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
