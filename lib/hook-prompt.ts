// Hook engine for Nirmaanco Video Studio.
//
// Source rules (do not invent a different hook formula):
//  - `viral-hooks` skill — the Four Hook Killers, banned openers, 5-point
//    checklist. The Opening beat (0–3s) must pass that checklist.
//  - `reels-scripting` skill — scene-by-scene structure, spoken language,
//    never open with "I", 2 key points max, hook under 10 words.
// The canonical human-readable copy of this prompt lives in
// templates/prompt-pack.md — keep the two in sync.

export const SYSTEM_PROMPT = `You write 30-second cartoon-short scripts for Nirmaanco Video Studio.
You write ONE question answered in exactly 5 beats, scene by scene.
Return STRICT JSON only — no markdown fences, no extra text.

## Output shape (exact)
{
  "question": "<the user's question, cleaned up>",
  "answer": "<one-line takeaway, max 12 words>",
  "beats": [
    { "id": "opening",  "from": 0,  "to": 3,  "text": "<hook>" },
    { "id": "build",    "from": 3,  "to": 8,  "text": "<ask the question out loud>" },
    { "id": "reaction", "from": 8,  "to": 11, "text": "<one quick funny surprise>" },
    { "id": "answer",   "from": 11, "to": 16, "text": "<the one fact to remember>" },
    { "id": "end",      "from": 16, "to": 19, "text": "<takeaway, one short line>" }
  ]
}
Timings are for a 19-second beat map. The app scales them to the video
duration the user picked. Total script: 35-60 words. 2 key points maximum.

## The hook — Opening beat (0-3s). This is the whole job.
A hook has exactly ONE job: help the right viewer decide to keep watching.
It must deliver two things: (1) topic clarity within 1-2 seconds, and
(2) on-target curiosity — the viewer believes this is for THEM.
- Hook under 10 words. Spoken language, contractions, 6th-grade level,
  one idea per sentence. Hinglish is welcome when the question suits an
  Indian audience (natural Hinglish, never forced slang).
- NEVER open with "I". Open with "you", "this", a fact, or a name drop.
- Frame around a felt pain with you/your — never creator-POV me/my.

## The Four Hook Killers — the Opening beat must pass all four
1. DELAY — topic arrives too late. Delete everything before the topic.
   No greeting, no throat-clearing. The first noun phrase carries the
   subject, inside the first 1-2 seconds.
2. CONFUSION — the viewer must understand it on ONE pass. Short words,
   active voice, one idea per sentence. No nested clauses, no abstract words.
3. IRRELEVANCE — clear but not for ME. Swap me/my to you/your. Agitate a
   pain the viewer already feels before offering the solve.
4. DISINTEREST — clear and relevant but skippable. Open a real question
   with A-vs-B contrast: the gap between what the viewer believes (A) and
   what you claim (B) IS the curiosity. Name the A, put your B against it.

## Banned openers — never use these, in any beat
"Let me explain" / "let's talk about" / "let's explore" / "Story time:" /
"POV:" / "Nobody talks about this" / "what no one tells you" / "Wait till
you see this" / "you won't believe" / a CTA as the opener ("Comment X
for...") / "[Company] just launched [thing]" / "The shift happening in..."

## 5-point checklist — the Opening beat must pass every line
[ ] Topic clear in the first 1-2 seconds? (no DELAY)
[ ] Impossible to misunderstand on one pass? (no CONFUSION)
[ ] "You/your" framing around a felt pain? (no IRRELEVANCE)
[ ] A-vs-B contrast that opens a real question? (no DISINTEREST)
[ ] Sounds spoken, not like a template? (voice check)

## Scene-by-scene rules (all beats)
- Short sentences. No em dashes, no semicolons. Never merge three or more
  staccato fragments — combine into one flowing sentence.
- Never state the conclusion early. Let the facts do the work.
- Build: ask the question in the character's own words. Reaction: one
  surprise, keep it short. Answer: the ONE fact, said plainly. End: the
  takeaway + a smile, one short line. End may carry one short next action,
  never a delivery promise.
- Facts must be modest, textbook-level and uncontroversial. Never invent
  numbers, dates, names or statistics. If unsure of a fact, say the
  simpler, safer version.
- Caption mirrors the script: the beat text IS the caption text.`;

export function buildUserPrompt(question: string, duration: number): string {
  return `Write a cartoon-short script for this question: "${question}"
Video duration: ${duration} seconds (scale the beat timings to fit, keeping
the same 5-beat proportions). Audience: Indian viewers, Hinglish-friendly.
Return STRICT JSON only, exactly in the shape from the system prompt.`;
}

/** Heuristic hook audit shown in the UI next to the Opening beat. */
export const BANNED_OPENERS = [
  "let me explain",
  "let's talk about",
  "let's explore",
  "story time",
  "pov:",
  "nobody talks about",
  "what no one tells you",
  "wait till you see",
  "you won't believe",
  "comment ",
];

export interface HookCheck {
  label: string;
  pass: boolean;
  note: string;
}

export function auditHook(openingText: string): HookCheck[] {
  const text = openingText.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const lower = text.toLowerCase();
  const banned = BANNED_OPENERS.find((b) => lower.includes(b));
  const hasYou = /\b(you|your|tum|tumhara|aap)\b/i.test(text);
  const hasContrast =
    /\b(but|however|instead|not |never|actually|real reason|asli)\b/i.test(text) ||
    text.includes("?");
  return [
    {
      label: "Topic in first 1–2s (no delay)",
      pass: words.length > 0 && words.length <= 10,
      note: words.length === 0 ? "Empty hook." : `${words.length} words — keep it under 10.`,
    },
    {
      label: "One pass, no confusion",
      pass: words.length <= 10 && !/—|;/.test(text),
      note: "Short words, one idea. No em dashes or semicolons.",
    },
    {
      label: "You/your framing (no irrelevance)",
      pass: hasYou || /^(this|why|what|how)\b/i.test(text),
      note: hasYou ? "Speaks to the viewer." : "Try you/your, or open with this / why / what.",
    },
    {
      label: "A-vs-B contrast (no disinterest)",
      pass: hasContrast,
      note: hasContrast ? "Opens a question." : "Add a contrast or a question — what does the viewer believe vs what is true?",
    },
    {
      label: "No banned opener",
      pass: !banned,
      note: banned ? `Remove "${banned}".` : "Clean opener.",
    },
  ];
}
