// Generation provider router — one entry point for the web UI, the API
// routes and the MCP generate_script tool.
//
// NO key from the customer. Provider order:
//   1. The caller's own Anthropic key in the request (kept for existing
//      clients — a customer who already has one can still use Claude).
//   2. ANTHROPIC_API_KEY env var (owner can add one later; preferred when set).
//   3. GEMINI_API_KEY env var — the server key, the default. Set it in
//      Vercel; the customer never sees it and never needs a key of their own.
//   4. Nothing configured → a clear "not set up yet" error (503 at the
//      route). The customer is never asked for a key — "paste your own
//      script" stays as the no-key alternative.
//
// Both providers return the exact same shape ({ script, hookRating } /
// { hook, audit }) from the same prompt and the same validation, so
// nothing downstream can tell which one ran.

import { generateScriptWithClaude, rewriteHookWithClaude } from "./claude";
import { generateScriptWithGemini, rewriteHookWithGemini } from "./gemini";
import type { Script } from "./script";
import type { HookRating } from "./hook-prompt";

export const NOT_CONFIGURED_ERROR =
  "Script generation is not set up on this server yet (no server key). " +
  "Paste your own script instead — no key needed.";

export interface GenerateInput {
  question: string;
  duration?: number;
  /** Optional: the caller's own Anthropic key (Claude). Server keys win otherwise. */
  apiKey?: string;
}

export async function generateScript(input: GenerateInput): Promise<{
  script: Script;
  hookRating: HookRating;
  provider: "claude" | "gemini";
}> {
  if (input.apiKey?.trim()) {
    const out = await generateScriptWithClaude(input);
    return { ...out, provider: "claude" };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    const out = await generateScriptWithClaude({
      question: input.question,
      duration: input.duration,
    });
    return { ...out, provider: "claude" };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    const out = await generateScriptWithGemini({
      question: input.question,
      duration: input.duration,
    });
    return { ...out, provider: "gemini" };
  }
  throw new Error(NOT_CONFIGURED_ERROR);
}

export async function rewriteHook(input: {
  hook: string;
  question: string;
  apiKey?: string;
}): Promise<{
  hook: string;
  audit: HookRating;
  provider: "claude" | "gemini";
}> {
  if (input.apiKey?.trim()) {
    const out = await rewriteHookWithClaude(input);
    return { ...out, provider: "claude" };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    const out = await rewriteHookWithClaude({ hook: input.hook, question: input.question });
    return { ...out, provider: "claude" };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    const out = await rewriteHookWithGemini({ hook: input.hook, question: input.question });
    return { ...out, provider: "gemini" };
  }
  throw new Error(NOT_CONFIGURED_ERROR);
}
