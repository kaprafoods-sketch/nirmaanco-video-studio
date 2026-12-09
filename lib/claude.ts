// Shared Claude script generation — used by POST /api/generate-script and
// by the MCP generate_script tool. BYOAI: the caller passes their OWN
// Anthropic key; it is used for this one request only — never stored,
// never logged, never written to disk. A server-side ANTHROPIC_API_KEY env
// var is an optional fallback for the owner testing the app.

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
