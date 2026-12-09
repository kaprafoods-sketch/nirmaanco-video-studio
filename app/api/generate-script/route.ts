import { NextResponse } from "next/server";
import { SYSTEM_PROMPT, buildUserPrompt } from "@/lib/hook-prompt";
import { validateScript, type Script } from "@/lib/script";

export const runtime = "nodejs";

const MODEL = "claude-sonnet-4-5";

/**
 * POST /api/generate-script
 * Body: { question: string, apiKey?: string, duration?: number }
 *
 * BYOAI: the caller pastes their OWN Anthropic key. The key is used for this
 * one request only — it is never stored, never logged, never written to disk.
 * A server-side ANTHROPIC_API_KEY env var is an optional fallback for the
 * owner testing the app. No key at all → 400 with a clear message.
 */
export async function POST(req: Request) {
  let body: { question?: unknown; apiKey?: unknown; duration?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "A question is required." }, { status: 400 });
  }
  const duration =
    typeof body.duration === "number" && [19, 30, 45].includes(body.duration)
      ? body.duration
      : 30;

  const apiKey =
    (typeof body.apiKey === "string" && body.apiKey.trim()) ||
    process.env.ANTHROPIC_API_KEY ||
    "";
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "No Anthropic API key. Paste your own key (kept in your browser only), or use 'paste your own script' instead — no key needed.",
      },
      { status: 400 }
    );
  }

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
        model: MODEL,
        max_tokens: 1500,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserPrompt(question, duration) }],
      }),
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach Anthropic: ${e instanceof Error ? e.message : "network error"}` },
      { status: 502 }
    );
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const status = res.status === 401 ? 401 : 502;
    return NextResponse.json(
      {
        error:
          res.status === 401
            ? "Anthropic rejected the key. Check it and try again — the key is never stored."
            : `Claude API error (${res.status}).`,
        detail: detail.slice(0, 300),
      },
      { status }
    );
  }

  const data = (await res.json()) as {
    content?: { type?: string; text?: string }[];
  };
  const text = (data.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { error: "Claude returned something that is not JSON. Try again." },
      { status: 502 }
    );
  }

  const checked = validateScript(parsed);
  if (!checked.ok) {
    return NextResponse.json(
      { error: `Claude returned an invalid script: ${checked.error}` },
      { status: 502 }
    );
  }

  // Scale the 19s beat map to the requested duration.
  const scale = duration / 19;
  const script: Script = {
    ...checked.script,
    beats: checked.script.beats.map((b) => ({
      ...b,
      from: Math.round(b.from * scale * 10) / 10,
      to: Math.round(b.to * scale * 10) / 10,
    })),
  };
  return NextResponse.json({ script });
}
