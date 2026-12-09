// Script model for Nirmaanco Video Studio.
// A script is one question answered in 5 beats, scene by scene.
// Beat windows below are the 30-second defaults (from the Nirmaanco
// cartoon-shorts flow); they scale linearly to other durations.

export type BeatId = "opening" | "build" | "reaction" | "answer" | "end";

export interface Beat {
  id: BeatId;
  label: string;
  /** start time in seconds */
  from: number;
  /** end time in seconds */
  to: number;
  text: string;
}

export interface Script {
  question: string;
  /** one-line takeaway, shown on the End beat */
  answer: string;
  beats: Beat[];
}

export const BEAT_META: { id: BeatId; label: string; from: number; to: number; hint: string }[] = [
  { id: "opening", label: "Opening", from: 0, to: 3, hint: "Start with the question in the scene — show, don't explain yet." },
  { id: "build", label: "Build", from: 3, to: 8, hint: "Ask the question out loud, in the character's own words." },
  { id: "reaction", label: "Reaction", from: 8, to: 11, hint: "A quick, funny beat — keep it short, one surprise." },
  { id: "answer", label: "Answer", from: 11, to: 16, hint: "The one fact the viewer must remember. Say it plainly." },
  { id: "end", label: "End", from: 16, to: 19, hint: "End on a smile and the takeaway, in one short line." },
];

/** Scale the 30s-default beat windows to any duration (seconds). */
export function beatsForDuration(duration: number): Beat[] {
  const base = 19; // the canonical 19s beat map above sums to 0–19
  return BEAT_META.map((b) => ({
    id: b.id,
    label: b.label,
    from: Math.round(((b.from / base) * duration) * 10) / 10,
    to: Math.round(((b.to / base) * duration) * 10) / 10,
    text: "",
  }));
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function totalWords(script: Script): number {
  return script.beats.reduce((n, b) => n + wordCount(b.text), 0);
}

export interface WordCue {
  word: string;
  start: number;
  end: number;
}

/** Spread a beat's words evenly across its time window (word-by-word captions). */
export function wordTimings(beat: Beat): WordCue[] {
  const words = beat.text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const span = beat.to - beat.from;
  const per = span / words.length;
  return words.map((word, i) => ({
    word,
    start: beat.from + i * per,
    end: beat.from + (i + 1) * per,
  }));
}

/**
 * Turn pasted free text (e.g. a script copied from ChatGPT / Claude / Muse
 * chat) into a 5-beat script. Lines are preferred; otherwise the text is
 * split into 5 roughly equal word-chunks.
 */
export function parsePastedScript(raw: string, question: string, duration: number): Script {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^(\d+[.)]\s*|[-*]\s*|#{1,3}\s*)/, "").trim())
    .filter(Boolean);
  const beats = beatsForDuration(duration);
  let chunks: string[];
  if (lines.length >= 5) {
    // Group lines into 5 buckets, keeping order.
    const per = lines.length / 5;
    chunks = Array.from({ length: 5 }, (_, i) =>
      lines.slice(Math.floor(i * per), Math.floor((i + 1) * per)).join(" ")
    );
  } else {
    const words = raw.split(/\s+/).filter(Boolean);
    const per = Math.ceil(words.length / 5);
    chunks = Array.from({ length: 5 }, (_, i) =>
      words.slice(i * per, (i + 1) * per).join(" ")
    );
  }
  beats.forEach((b, i) => {
    b.text = chunks[i] ?? "";
  });
  const answer = beats[3]?.text || beats[4]?.text || "";
  return { question, answer, beats };
}

/** Validate a script object coming from the API or the editor. */
export function validateScript(input: unknown): { ok: true; script: Script } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Script must be an object." };
  const s = input as Partial<Script>;
  if (typeof s.question !== "string" || !s.question.trim())
    return { ok: false, error: "Script needs a question." };
  if (!Array.isArray(s.beats) || s.beats.length !== 5)
    return { ok: false, error: "Script needs exactly 5 beats." };
  const ids: BeatId[] = ["opening", "build", "reaction", "answer", "end"];
  for (let i = 0; i < 5; i++) {
    const b = s.beats[i] as Partial<Beat>;
    if (b?.id !== ids[i]) return { ok: false, error: `Beat ${i + 1} must be "${ids[i]}".` };
    if (typeof b?.text !== "string" || !b.text.trim())
      return { ok: false, error: `Beat "${ids[i]}" has no text.` };
    if (typeof b?.from !== "number" || typeof b?.to !== "number" || b.to <= b.from)
      return { ok: false, error: `Beat "${ids[i]}" has bad timings.` };
  }
  return { ok: true, script: s as Script };
}
