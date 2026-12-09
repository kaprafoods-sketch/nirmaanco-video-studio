import { NextResponse } from "next/server";
import { SYSTEM_PROMPT, auditHookFull } from "@/lib/hook-prompt";

export const runtime = "nodejs";

/**
 * POST /api/rewrite-hook
 * Body: { hook: string, question: string, apiKey?: string }
 * Rewrites a failing hook with Claude using the viral-hooks rules, and
 * returns the rewrite + its fresh audit. Same BYOAI key rules as
 * /api/generate-script: key is used for this one request only.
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

  const apiKey =
    (typeof body.apiKey === "string" && body.apiKey.trim()) ||
    process.env.ANTHROPIC_API_KEY ||
    "";
  if (!apiKey) {
    return NextResponse.json(
      { error: "No Anthropic API key. Paste your key on step 1 to rewrite with Claude." },
      { status: 400 }
    );
  }

  const audit = auditHookFull(hook);
  const failing = audit.checks.filter((c) => !c.pass).map((c) => `${c.killer}: ${c.note}`);

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        max_tokens: 400,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content:
              `Rewrite this reel hook for the question "${question}".\n` +
              `Current hook: "${hook}"\n` +
              `Audit failures:\n${failing.map((f) => `- ${f}`).join("\n")}\n` +
              `Return STRICT JSON only: {"hook": "<rewritten hook, under 10 words>"}. ` +
              `Keep the topic in the first 1-2 seconds, you/your framing, A-vs-B contrast, spoken language.`,
          },
        ],
      }),
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach Anthropic: ${e instanceof Error ? e.message : "network error"}` },
      { status: 502 }
    );
  }
  if (!res.ok) {
    return NextResponse.json(
      { error: res.status === 401 ? "Anthropic rejected the key." : `Claude API error (${res.status}).` },
      { status: res.status === 401 ? 401 : 502 }
    );
  }
  const data = (await res.json()) as { content?: { type?: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  let parsed: { hook?: unknown };
  try {
    parsed = JSON.parse(text) as { hook?: unknown };
  } catch {
    return NextResponse.json({ error: "Claude returned something that is not JSON." }, { status: 502 });
  }
  if (typeof parsed.hook !== "string" || !parsed.hook.trim()) {
    return NextResponse.json({ error: "Claude returned no hook." }, { status: 502 });
  }
  const newHook = parsed.hook.trim();
  return NextResponse.json({ hook: newHook, audit: auditHookFull(newHook) });
}
