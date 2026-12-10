// Gemini script generation — same interface and output shape as
// lib/claude.ts, so the web UI, the API routes and the MCP tool can use
// either provider without knowing which one ran.
//
// Server key: GEMINI_API_KEY env var (set in Vercel). The key is used for
// the request only — never stored, never logged, never written to disk.
// A caller may still pass their own key per call (apiKey), same as Claude.
//
// Model notes (verified live 2026-12-10 against this account):
// - gemini-2.5-flash is retired for new users (API returns 404).
// - gemini-3.5-flash-lite overloads easily (503 on the first probe).
// - gemini-3.5-flash works; on 503/429 we retry once with the lite model.
// - Thinking must be off (thinkingBudget 0): with thinking on, the
//   thinking tokens eat the output budget and the JSON comes back cut off
//   mid-string. responseMimeType application/json enforces strict JSON.

import { SYSTEM_PROMPT, buildUserPrompt, auditHookFull } from "./hook-prompt";
import { validateScript, type Script } from "./script";

const MODEL = "gemini-3.5-flash";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

export interface GenerateInput {
  question: string;
  duration?: number;
  apiKey?: string;
}

type GeminiPart = { text?: string };

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
  error?: { code?: number; message?: string; status?: string };
}

async function callGemini(
  model: string,
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: maxTokens,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal: AbortSignal.timeout(60000),
      }
    );
  } catch (e) {
    throw new Error(
      `Could not reach Gemini: ${e instanceof Error ? e.message : "network error"}`
    );
  }

  const data = (await res.json().catch(() => null)) as GeminiResponse | null;
  if (!res.ok) {
    const code = data?.error?.code ?? res.status;
    const msg = data?.error?.message ?? "";
    if (code === 400 && /API_KEY_INVALID/i.test(msg)) {
      throw new Error("Gemini rejected the key.");
    }
    if (code === 429) {
      const err = new Error("Gemini rate limit hit — try again in a minute.") as Error & {
        retryable?: boolean;
      };
      err.retryable = true;
      throw err;
    }
    if (code === 503) {
      const err = new Error("Gemini is busy right now.") as Error & { retryable?: boolean };
      err.retryable = true;
      throw err;
    }
    throw new Error(`Gemini API error (${code}).`);
  }

  const text = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  if (!text) throw new Error("Gemini returned no text. Try again.");
  return text;
}

function isRetryable(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { retryable?: boolean }).retryable === true
  );
}

function resolveKey(apiKey?: string): string {
  return apiKey?.trim() || process.env.GEMINI_API_KEY || "";
}

/**
 * Normalise beat timings to the requested duration. The model is asked for
 * the 19-second beat map, but it sometimes scales the timings itself (e.g.
 * returning a 0–30s map for a 30s video). Scaling from the model's own last
 * beat end is correct in both cases; the Claude path assumes the 19s map.
 */
function normaliseBeats(script: Script, duration: number): Script {
  const lastTo = script.beats[script.beats.length - 1]?.to ?? 19;
  const scale = lastTo > 0 ? duration / lastTo : 1;
  return {
    ...script,
    beats: script.beats.map((b) => ({
      ...b,
      from: Math.round(b.from * scale * 10) / 10,
      to: Math.round(b.to * scale * 10) / 10,
    })),
  };
}

export async function generateScriptWithGemini(input: GenerateInput): Promise<{
  script: Script;
  hookRating: ReturnType<typeof auditHookFull>;
}> {
  const question = input.question.trim();
  if (!question) throw new Error("A question is required.");
  const duration = [19, 30, 45].includes(input.duration ?? 30) ? input.duration! : 30;
  const apiKey = resolveKey(input.apiKey);
  if (!apiKey) {
    throw new Error(
      "No Gemini API key. Set GEMINI_API_KEY on the server — the customer never needs a key."
    );
  }

  const userPrompt = buildUserPrompt(question, duration);
  let text: string;
  try {
    text = await callGemini(MODEL, apiKey, SYSTEM_PROMPT, userPrompt, 1500);
  } catch (e) {
    // One retry on the lite model when the primary is overloaded/rate-limited.
    if (isRetryable(e)) {
      text = await callGemini(FALLBACK_MODEL, apiKey, SYSTEM_PROMPT, userPrompt, 1500);
    } else {
      throw e;
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Gemini returned text that is not JSON. Try again.");
  }
  const checked = validateScript(parsed);
  if (!checked.ok) throw new Error(`Gemini returned an invalid script: ${checked.error}`);
  const script = normaliseBeats(checked.script, duration);
  const hookRating = auditHookFull(script.beats[0].text);
  return { script, hookRating };
}

export async function rewriteHookWithGemini(input: {
  hook: string;
  question: string;
  apiKey?: string;
}): Promise<{ hook: string; audit: ReturnType<typeof auditHookFull> }> {
  const hook = input.hook.trim();
  const question = input.question.trim();
  if (!hook) throw new Error("A hook is required.");
  const apiKey = resolveKey(input.apiKey);
  if (!apiKey) {
    throw new Error(
      "No Gemini API key. Set GEMINI_API_KEY on the server — the customer never needs a key."
    );
  }

  const audit = auditHookFull(hook);
  const failing = audit.checks.filter((c) => !c.pass).map((c) => `${c.killer}: ${c.note}`);
  const userPrompt =
    `Rewrite this reel hook for the question "${question}".\n` +
    `Current hook: "${hook}"\n` +
    `Audit failures:\n${failing.map((f) => `- ${f}`).join("\n")}\n` +
    `Return STRICT JSON only: {"hook": "<rewritten hook, under 10 words>"}. ` +
    `Keep the topic in the first 1-2 seconds, you/your framing, A-vs-B contrast, spoken language.`;

  let text: string;
  try {
    text = await callGemini(MODEL, apiKey, SYSTEM_PROMPT, userPrompt, 400);
  } catch (e) {
    if (isRetryable(e)) {
      text = await callGemini(FALLBACK_MODEL, apiKey, SYSTEM_PROMPT, userPrompt, 400);
    } else {
      throw e;
    }
  }

  let parsed: { hook?: unknown };
  try {
    parsed = JSON.parse(text) as { hook?: unknown };
  } catch {
    throw new Error("Gemini returned something that is not JSON.");
  }
  if (typeof parsed.hook !== "string" || !parsed.hook.trim()) {
    throw new Error("Gemini returned no hook.");
  }
  const newHook = parsed.hook.trim();
  return { hook: newHook, audit: auditHookFull(newHook) };
}
