// Shared Claude script generation — used by POST /api/generate-script and
// by the MCP generate_script tool. The caller may pass their OWN Anthropic
// key; it is used for this one request only — never stored, never logged,
// never written to disk. A server-side ANTHROPIC_API_KEY env var is the
// other path (preferred over Gemini when set). See lib/generate.ts.

import { SYSTEM_PROMPT, buildUserPrompt, auditHookFull } from "./hook-prompt";
import { validateScript, type Script } from "./script";

const MODEL = "claude-sonnet-4-5";

export interface GenerateInput {
  question: string;
  duration?: number;
  apiKey?: string;
}

export async function generateScriptWithClaude(input: GenerateInput): Promise<{
  script: Script;
  hookRating: ReturnType<typeof auditHookFull>;
}> {
  const question = input.question.trim();
  if (!question) throw new Error("A question is required.");
  const duration = [19, 30, 45].includes(input.duration ?? 30) ? input.duration! : 30;
  const apiKey = input.apiKey?.trim() || process.env.ANTHROPIC_API_KEY || "";
  if (!apiKey) {
    throw new Error(
      "No Anthropic API key. Pass your own key (kept in your browser / client only), " +
        "or use 'paste your own script' instead — no key needed."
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
    throw new Error(
      `Could not reach Anthropic: ${e instanceof Error ? e.message : "network error"}`
    );
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("Anthropic rejected the key. Check it and try again — the key is never stored.");
    }
    throw new Error(`Claude API error (${res.status}).`);
  }

  const data = await res.json().catch(() => null);
  const text = (
    Array.isArray(data?.content)
      ? data.content
          .filter((b: { type?: string }) => b.type === "text")
          .map((b: { text?: string }) => b.text ?? "")
          .join("")
      : ""
  )
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Claude returned text that is not JSON. Try again.");
  }
  const checked = validateScript(parsed);
  if (!checked.ok) throw new Error(`Claude returned an invalid script: ${checked.error}`);
  // Scale the 19s beat map to the requested duration (same as the web UI).
  const scale = duration / 19;
  const script: Script = {
    ...checked.script,
    beats: checked.script.beats.map((b) => ({
      ...b,
      from: Math.round(b.from * scale * 10) / 10,
      to: Math.round(b.to * scale * 10) / 10,
    })),
  };
  const hookRating = auditHookFull(script.beats[0].text);
  return { script, hookRating };
}

/** Rewrite a failing hook with Claude, using the viral-hooks rules. */
export async function rewriteHookWithClaude(input: {
  hook: string;
  question: string;
  apiKey?: string;
}): Promise<{ hook: string; audit: ReturnType<typeof auditHookFull> }> {
  const hook = input.hook.trim();
  const question = input.question.trim();
  if (!hook) throw new Error("A hook is required.");
  const apiKey = input.apiKey?.trim() || process.env.ANTHROPIC_API_KEY || "";
  if (!apiKey) {
    throw new Error(
      "No Anthropic API key. Pass your own key (kept in your browser / client only), " +
        "or edit the Opening beat by hand."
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
        model: MODEL,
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
    throw new Error(
      `Could not reach Anthropic: ${e instanceof Error ? e.message : "network error"}`
    );
  }
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error("Anthropic rejected the key. Check it and try again — the key is never stored.");
    }
    throw new Error(`Claude API error (${res.status}).`);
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
    throw new Error("Claude returned something that is not JSON.");
  }
  if (typeof parsed.hook !== "string" || !parsed.hook.trim()) {
    throw new Error("Claude returned no hook.");
  }
  const newHook = parsed.hook.trim();
  return { hook: newHook, audit: auditHookFull(newHook) };
}
