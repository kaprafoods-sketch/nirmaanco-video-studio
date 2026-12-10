import { NextResponse } from "next/server";
import { rewriteHook, NOT_CONFIGURED_ERROR } from "@/lib/generate";

export const runtime = "nodejs";

/**
 * POST /api/rewrite-hook
 * Body: { hook: string, question: string, apiKey?: string }
 * Rewrites a failing hook using the viral-hooks rules, and returns the
 * rewrite + its fresh audit. Same server-key rules as /api/generate-script:
 * no key needed from the customer — GEMINI_API_KEY env var by default,
 * ANTHROPIC_API_KEY env var if set; a caller may still pass their own
 * Anthropic key (apiKey) to use Claude. No server key configured yet →
 * 503; edit the Opening beat by hand instead.
 */
export async function POST(req: Request) {
  let body: { hook?: unknown; question?: unknown; apiKey?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const hook = typeof body.hook === "string" ? body.hook.trim() : "";
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!hook) return NextResponse.json({ error: "A hook is required." }, { status: 400 });

  const apiKey = typeof body.apiKey === "string" ? body.apiKey : undefined;

  try {
    const { hook: newHook, audit, provider } = await rewriteHook({ hook, question, apiKey });
    return NextResponse.json({ hook: newHook, audit, provider });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Hook rewrite failed.";
    const status = /rejected the key/i.test(message)
      ? 401
      : message === NOT_CONFIGURED_ERROR
        ? 503
        : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
