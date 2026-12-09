"use client";

import { useEffect, useRef, useState } from "react";
import { Player } from "@remotion/player";
import { CartoonShort } from "@/remotion/CartoonShort";
import type { Script } from "@/lib/script";
import {
  beatsForDuration,
  parsePastedScript,
  totalWords,
  wordCount,
} from "@/lib/script";
import { THEMES } from "@/lib/themes";
import { auditHook } from "@/lib/hook-prompt";

/** Niche select — each niche ships 3 question suggestions. */
const NICHES: Record<string, string[]> = {
  Science: [
    "Why do many Indian trains have a big X on the last coach?",
    "How does a pressure cooker know when to whistle?",
    "Why do we see lightning before we hear thunder?",
  ],
  "Tech & AI": [
    "How does ChatGPT actually write an answer?",
    "Why does my phone get slow after two years?",
    "What is the cloud, and where is my photo really stored?",
  ],
  "Money & Business": [
    "What is compounding, and why does everyone say start early?",
    "Why do companies give free trials?",
    "Why does the price of gold keep going up and down?",
  ],
  "Health & Body": [
    "Why do we yawn when someone else yawns?",
    "Why does exercise make you feel happy?",
    "Why does cutting an onion make you cry?",
  ],
  Space: [
    "Why is the Moon sometimes visible in daytime?",
    "Why do stars twinkle but planets don't?",
    "Why is the sky blue?",
  ],
};

const DURATIONS = [19, 30, 45];
const KEY_STORAGE = "nvs-anthropic-key";

type Step = 1 | 2 | 3 | 4;

interface JobState {
  status: string;
  progress: number;
  message: string;
  error?: string;
  hint?: string;
}

export default function StudioPage() {
  const [step, setStep] = useState<Step>(1);
  const [question, setQuestion] = useState("");
  const [niche, setNiche] = useState("Science");
  const [duration, setDuration] = useState(30);
  const [apiKey, setApiKey] = useState("");
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [script, setScript] = useState<Script | null>(null);
  const [themeId, setThemeId] = useState("flat-2d");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [renderHint, setRenderHint] = useState("");
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<JobState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    try {
      setApiKey(localStorage.getItem(KEY_STORAGE) ?? "");
    } catch {
      // private mode — key just won't persist
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  function saveKey(value: string) {
    setApiKey(value);
    try {
      if (value.trim()) localStorage.setItem(KEY_STORAGE, value.trim());
      else localStorage.removeItem(KEY_STORAGE);
    } catch {
      // ignore
    }
  }

  async function generateScript() {
    if (!question.trim()) {
      setError("Type a question first — that is step 1.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim(), apiKey: apiKey.trim(), duration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Script generation failed.");
      setScript(data.script as Script);
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Script generation failed.");
    } finally {
      setBusy(false);
    }
  }

  function usePastedScript() {
    if (!question.trim()) {
      setError("Type the question first, then paste the script for it.");
      return;
    }
    if (!pasted.trim()) {
      setError("Paste a script first — copy it from ChatGPT, Claude or Muse chat.");
      return;
    }
    setScript(parsePastedScript(pasted, question.trim(), duration));
    setError("");
    setStep(2);
  }

  function updateBeat(index: number, text: string) {
    if (!script) return;
    const beats = script.beats.map((b, i) => (i === index ? { ...b, text } : b));
    setScript({ ...script, beats });
  }

  function changeDuration(next: number) {
    setDuration(next);
    if (script) {
      const beats = beatsForDuration(next);
      beats.forEach((b, i) => {
        b.text = script.beats[i]?.text ?? "";
      });
      setScript({ ...script, beats });
    }
  }

  async function startRender() {
    if (!script) return;
    setBusy(true);
    setError("");
    setRenderHint("");
    try {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, themeId, duration }),
      });
      const data = await res.json();
      if (!res.ok) {
        // 501 on serverless: this server cannot render — show the honest
        // error + the local command right here, no hanging job.
        setError(data.error ?? "Could not start the render.");
        if (data.hint) setRenderHint(data.hint as string);
        return;
      }
      setJobId(data.jobId as string);
      setJob({ status: "queued", progress: 0, message: "Render queued." });
      setStep(4);
      setElapsed(0);
      const started = Date.now();
      pollRef.current = setInterval(async () => {
        setElapsed(Math.round((Date.now() - started) / 1000));
        try {
          const r = await fetch(`/api/jobs/${data.jobId}`);
          if (r.status === 404) {
            // Serverless deployments do not share the in-memory job store,
            // so the job is unreachable — say so instead of polling forever.
            if (pollRef.current) clearInterval(pollRef.current);
            setJob({
              status: "failed",
              progress: 0,
              message: "Render status is not available on this deployment.",
              error: "Serverless functions do not share job state, so this render cannot be tracked here.",
              hint:
                "Render locally instead:\n" +
                "  git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio\n" +
                "  npm install && npm run render -- --script <your-script.json> --theme <theme-id> --out out/video.mp4\n" +
                "Or set up Remotion Lambda (needs your AWS account): npm run lambda:deploy — see README.",
            });
            return;
          }
          const j = (await r.json()) as JobState;
          setJob(j);
          if (j.status === "ready" || j.status === "failed") {
            if (pollRef.current) clearInterval(pollRef.current);
          }
        } catch {
          // keep polling; a single failed poll is not a failed render
        }
      }, 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the render.");
    } finally {
      setBusy(false);
    }
  }

  function resetAll() {
    if (pollRef.current) clearInterval(pollRef.current);
    setStep(1);
    setScript(null);
    setJob(null);
    setJobId("");
    setError("");
    setRenderHint("");
    setElapsed(0);
  }

  const opening = script?.beats[0];
  const hookChecks = opening ? auditHook(opening.text) : [];
  const selectedTheme = THEMES.find((t) => t.id === themeId);

  return (
    <div>
      {/* steps header */}
      <ol className="flex flex-wrap gap-2 text-sm font-bold">
        {[
          ["1", "Ask a question"],
          ["2", "Script, scene by scene"],
          ["3", "Pick a theme"],
          ["4", "Render MP4"],
        ].map(([n, label]) => (
          <li
            key={n}
            className={`rounded-full border-2 px-4 py-2 ${
              step === Number(n)
                ? "border-ink bg-ink text-white"
                : step > Number(n)
                  ? "border-ember bg-ember/10 text-ember"
                  : "border-ink/20 text-ink/50"
            }`}
          >
            Step {n} · {label}
          </li>
        ))}
      </ol>

      {/* ============ STEP 1 — question only ============ */}
      {step === 1 && (
        <section className="mt-8">
          <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            Ask one question.
            <br />
            <span className="text-ember">Get a cartoon short.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-lg text-ink/70">
            Type the question your video answers. The script is written scene
            by scene next — the theme comes only after the script is ready.
          </p>

          {/* Connect your AI — prominent on the home page (BYOAI) */}
          <h2 className="mt-8 text-sm font-black tracking-wide text-ink/60">
            CONNECT YOUR AI — BRING YOUR OWN PLAN, NO INSTALL NEEDED
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border-2 border-ink bg-amber/20 p-4">
              <p className="text-xs font-black tracking-wide text-ember">LIVE NOW</p>
              <h3 className="mt-1 font-black">Claude — your API key</h3>
              <p className="mt-1 text-sm text-ink/70">
                Paste your Anthropic key below. It stays in your browser only.
              </p>
            </div>
            <div className="rounded-2xl border-2 border-ink/30 p-4">
              <p className="text-xs font-black tracking-wide text-ember">LIVE NOW</p>
              <h3 className="mt-1 font-black">ChatGPT / Muse chat</h3>
              <p className="mt-1 text-sm text-ink/70">
                No key needed — ask in your own AI chat, paste the script here.
              </p>
            </div>
            <div className="rounded-2xl border-2 border-dashed border-ink/30 p-4">
              <p className="text-xs font-black tracking-wide text-ink/50">COMING SOON</p>
              <h3 className="mt-1 font-black">MCP connect</h3>
              <p className="mt-1 text-sm text-ink/70">
                Connect your Claude Code, ChatGPT or Muse plan once — generate
                without pasting keys.
              </p>
            </div>
          </div>

          <label className="mt-8 block text-sm font-bold">Your question</label>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={2}
            placeholder="Why do many Indian trains have a big X on the last coach?"
            className="mt-2 w-full rounded-2xl border-2 border-ink p-4 text-lg outline-none focus:border-ember"
          />

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">Niche:</span>
            {Object.keys(NICHES).map((n) => (
              <button
                key={n}
                onClick={() => setNiche(n)}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${
                  niche === n ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ember"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {NICHES[niche].map((q) => (
              <button
                key={q}
                onClick={() => setQuestion(q)}
                className="rounded-full border border-ink/30 px-3 py-1 text-left text-sm hover:border-ember hover:text-ember"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <label className="text-sm font-bold">Video length</label>
            <div className="flex gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDuration(d)}
                  className={`rounded-full border-2 px-4 py-2 font-bold ${
                    duration === d ? "border-ink bg-ink text-white" : "border-ink/20"
                  }`}
                >
                  {d}s
                </button>
              ))}
            </div>
            <span className="text-sm text-ink/50">30 seconds is the default.</span>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {/* Path A: BYOAI generation */}
            <div className="rounded-3xl border-2 border-ink p-6">
              <h2 className="text-xl font-black">Generate the script with Claude</h2>
              <p className="mt-2 text-sm text-ink/70">
                Paste your own Anthropic API key. It stays in <em>your</em>{" "}
                browser (localStorage) and is sent with this one request only —
                never stored on our server.
              </p>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => saveKey(e.target.value)}
                placeholder="sk-ant-…"
                autoComplete="off"
                className="mt-4 w-full rounded-xl border-2 border-ink/30 p-3 font-mono text-sm outline-none focus:border-ember"
              />
              <button
                onClick={generateScript}
                disabled={busy}
                className="mt-4 w-full rounded-full bg-ember py-3 font-bold text-white hover:bg-ink disabled:opacity-50"
              >
                {busy ? "Writing your script…" : "Generate script →"}
              </button>
              <p className="mt-3 text-xs text-ink/50">
                No key? Get one at console.anthropic.com — you pay Anthropic
                directly, about ₹2 per script.
              </p>
            </div>

            {/* Path B: paste your own script */}
            <div className="rounded-3xl border-2 border-ink/20 p-6">
              <h2 className="text-xl font-black">Or paste your own script</h2>
              <p className="mt-2 text-sm text-ink/70">
                Already have a script from ChatGPT, Claude or Muse chat? Paste
                it — no key needed. It is split into the 5 beats for you.
              </p>
              <button
                onClick={() => setShowPaste((v) => !v)}
                className="mt-4 rounded-full border-2 border-ink px-4 py-2 font-bold hover:border-ember hover:text-ember"
              >
                {showPaste ? "Hide paste box" : "Paste a script instead"}
              </button>
              {showPaste && (
                <>
                  <textarea
                    value={pasted}
                    onChange={(e) => setPasted(e.target.value)}
                    rows={6}
                    placeholder={"Paste your script here — one beat per line works best, or just paste the whole text."}
                    className="mt-4 w-full rounded-xl border-2 border-ink/30 p-3 text-sm outline-none focus:border-ember"
                  />
                  <button
                    onClick={usePastedScript}
                    className="mt-3 w-full rounded-full bg-ink py-3 font-bold text-white hover:bg-ember"
                  >
                    Use this script →
                  </button>
                </>
              )}
            </div>
          </div>

          {error && (
            <p className="mt-6 rounded-2xl bg-ember/10 p-4 font-semibold text-ember">{error}</p>
          )}
        </section>
      )}

      {/* ============ STEP 2 — script editor ============ */}
      {step === 2 && script && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Your script, scene by scene</h1>
          <p className="mt-3 text-lg text-ink/70">
            {script.question} · {totalWords(script)} words · {duration}s ·{" "}
            <button onClick={() => changeDuration(duration === 30 ? 19 : duration === 19 ? 45 : 30)} className="font-bold text-ember underline">
              change length ({duration}s)
            </button>
          </p>

          {/* hook audit + rating — Opening beat must pass the viral-hooks checklist */}
          <div className="mt-6 rounded-3xl border-2 border-ink bg-amber/15 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-black">Hook check — Opening beat (0–3s)</h2>
              <span className="rounded-full bg-ink px-3 py-1 text-sm font-black text-white">
                Hook rating: {hookChecks.filter((c) => c.pass).length}/5 ·{" "}
                {hookChecks.filter((c) => c.pass).length === 5
                  ? "Ready to ship"
                  : hookChecks.filter((c) => c.pass).length === 4
                    ? "Strong"
                    : hookChecks.filter((c) => c.pass).length === 3
                      ? "Needs work"
                      : "Rewrite the hook"}
              </span>
            </div>
            <p className="text-sm text-ink/70">
              From the viral-hooks skill: the hook must pass all five before it ships.
            </p>
            <ul className="mt-3 space-y-1 text-sm">
              {hookChecks.map((c) => (
                <li key={c.label} className="flex gap-2">
                  <span className={c.pass ? "font-black text-green-700" : "font-black text-ember"}>
                    {c.pass ? "✓" : "✗"}
                  </span>
                  <span>
                    <strong>{c.label}:</strong> {c.note}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 space-y-4">
            {script.beats.map((beat, i) => (
              <div key={beat.id} className="rounded-3xl border-2 border-ink/20 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-black">
                    {beat.label} · {beat.from}–{beat.to}s
                  </h3>
                  <span className="text-sm text-ink/50">{wordCount(beat.text)} words</span>
                </div>
                <textarea
                  value={beat.text}
                  onChange={(e) => updateBeat(i, e.target.value)}
                  rows={2}
                  className="mt-2 w-full rounded-xl border border-ink/20 p-3 outline-none focus:border-ember"
                />
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => setStep(1)}
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
            >
              ← Back to question
            </button>
            <button
              onClick={generateScript}
              disabled={busy || !apiKey.trim()}
              title={apiKey.trim() ? "Regenerate with Claude" : "Paste a Claude key on step 1 to regenerate"}
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember disabled:opacity-40"
            >
              {busy ? "Regenerating…" : "Regenerate with Claude"}
            </button>
            <button
              onClick={() => setStep(3)}
              className="rounded-full bg-ember px-6 py-3 font-bold text-white hover:bg-ink"
            >
              Script looks good — pick a theme →
            </button>
          </div>
          {error && (
            <p className="mt-6 rounded-2xl bg-ember/10 p-4 font-semibold text-ember">{error}</p>
          )}
        </section>
      )}

      {/* ============ STEP 3 — theme picker (AFTER script) ============ */}
      {step === 3 && script && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Pick a theme</h1>
          <p className="mt-3 text-lg text-ink/70">
            The script stays the same — only the look changes. Pick one, then
            review the live preview before you render.
          </p>

          {/* Review — live preview, plays in the browser, no render needed */}
          <div className="mt-6 flex flex-col items-center gap-4 rounded-3xl border-2 border-ink bg-ink/5 p-6 sm:flex-row sm:items-start">
            <div
              className="shrink-0 overflow-hidden rounded-2xl border-2 border-ink"
              style={{ width: 216, height: 384 }}
            >
              <Player
                component={CartoonShort}
                inputProps={{ script, theme: selectedTheme ?? THEMES[0], duration }}
                durationInFrames={duration * 30}
                fps={30}
                compositionWidth={1080}
                compositionHeight={1920}
                style={{ width: "100%", height: "100%" }}
                controls
                clickToPlay
              />
            </div>
            <div>
              <h2 className="font-black">Review — live preview</h2>
              <p className="mt-2 text-sm text-ink/70">
                This is your actual video playing in the browser — same
                script, same {selectedTheme?.name ?? "theme"}, same captions.
                Scrub it, check the hook lands in the first 3 seconds, then
                render the MP4 below. Cast and stage stay minimal on purpose:
                one character, one scene, the question does the work.
              </p>
              <p className="mt-2 text-sm text-ink/70">
                Preview frames to check: <strong>Opening</strong> (hook on
                screen), <strong>Reaction</strong> (the surprise beat),{" "}
                <strong>End</strong> (takeaway on screen).
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {THEMES.map((t) => {
              const selected = t.id === themeId;
              return (
                <button
                  key={t.id}
                  onClick={() => setThemeId(t.id)}
                  className={`overflow-hidden rounded-3xl border-2 text-left transition ${
                    selected ? "border-ink ring-4 ring-ember/40" : "border-ink/20 hover:border-ink"
                  }`}
                >
                  <div
                    className="flex h-28 items-end justify-between p-4"
                    style={{ background: `linear-gradient(135deg, ${t.bg}, ${t.bg2})` }}
                  >
                    <span
                      className="rounded-full px-3 py-1 text-sm font-black"
                      style={{ background: t.ink, color: t.bg }}
                    >
                      Aa
                    </span>
                    <span
                      className="h-10 w-10 rounded-full border-2"
                      style={{ background: t.character, borderColor: t.ink }}
                    />
                    <span
                      className="h-8 w-8 rounded-lg"
                      style={{ background: t.accent }}
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-black">{t.name}</h3>
                      {selected && <span className="text-sm font-black text-ember">✓ Selected</span>}
                    </div>
                    <p className="mt-1 text-sm text-ink/60">{t.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => setStep(2)}
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
            >
              ← Back to script
            </button>
            <button
              onClick={startRender}
              disabled={busy}
              className="rounded-full bg-ember px-6 py-3 font-bold text-white hover:bg-ink disabled:opacity-50"
            >
              {busy ? "Starting render…" : `Render ${duration}s video →`}
            </button>
          </div>
          <p className="mt-4 text-sm text-ink/50">
            1080×1920 · 30fps · word-by-word captions · no baked audio (you add
            trending audio in-app). {selectedTheme ? `Theme: ${selectedTheme.name}.` : ""}
          </p>
          {error && (
            <p className="mt-6 rounded-2xl bg-ember/10 p-4 font-semibold text-ember">{error}</p>
          )}
          {renderHint && (
            <pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-ink p-4 font-mono text-sm text-paper">
              {renderHint}
            </pre>
          )}
        </section>
      )}

      {/* ============ STEP 4 — render status ============ */}
      {step === 4 && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Rendering your video</h1>
          {job ? (
            <div className="mt-6 rounded-3xl border-2 border-ink p-6">
              <p className="text-lg font-bold">
                {job.status === "ready"
                  ? "Ready!"
                  : job.status === "failed"
                    ? "Render could not run here"
                    : `Working… ${elapsed}s`}
              </p>
              <p className="mt-1 text-ink/70">{job.message}</p>
              <div className="mt-4 h-4 overflow-hidden rounded-full bg-ink/10">
                <div
                  className={`h-full rounded-full ${job.status === "failed" ? "bg-ember" : "bg-ember"}`}
                  style={{ width: `${Math.round(job.progress * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-ink/50">
                {Math.round(job.progress * 100)}% · job {jobId}
              </p>

              {job.status === "ready" && (
                <>
                  <a
                    href={`/api/jobs/${jobId}/download`}
                    className="mt-6 inline-block rounded-full bg-ember px-6 py-3 font-bold text-white hover:bg-ink"
                  >
                    Download MP4 (1080×1920)
                  </a>
                  <p className="mt-4 text-sm text-ink/60">
                    Post it: Instagram connect + direct upload + scheduling is
                    coming soon — via a third-party integration on its free
                    tier, no direct Meta integration. For now, download the
                    MP4 and post it from your phone.
                  </p>
                </>
              )}

              {job.status === "failed" && (
                <div className="mt-6">
                  {job.error && (
                    <p className="rounded-2xl bg-ember/10 p-4 font-semibold text-ember">{job.error}</p>
                  )}
                  {job.hint && (
                    <pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-ink p-4 font-mono text-sm text-paper">
                      {job.hint}
                    </pre>
                  )}
                  <p className="mt-4 text-sm text-ink/60">
                    Your script and theme are saved on this page — nothing is
                    lost. Render locally with the command above, or set up
                    Remotion Lambda (README) for cloud rendering.
                  </p>
                </div>
              )}

              {job.status !== "ready" && job.status !== "failed" && elapsed > 90 && (
                <p className="mt-4 text-sm text-ink/60">
                  Still rendering after {elapsed}s — a 30s video usually takes
                  1–3 minutes on a local machine. If this deployment cannot
                  render, the job will fail with the local command instead of
                  hanging.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-6 text-ink/70">Starting your render…</p>
          )}
          <button
            onClick={resetAll}
            className="mt-6 rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
          >
            ← Make another video
          </button>
        </section>
      )}

      {/* footer note */}
      <section className="mt-14 rounded-3xl bg-ink p-6 text-paper">
        <h2 className="font-black">How it works</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-paper/80">
          <li>Ask one question — nothing else on the first screen.</li>
          <li>Claude writes a 5-beat script (Opening / Build / Reaction / Answer / End), or you paste your own.</li>
          <li>You pick a theme — only after the script is ready.</li>
          <li>Remotion renders a 1080×1920 MP4 with word-by-word captions. No audio baked in.</li>
        </ol>
        <p className="mt-3 text-xs text-paper/60">
          Your Anthropic key never leaves your browser except to Anthropic, for
          that one request. No install needed — everything runs in the browser
          plus our server.
        </p>
      </section>
    </div>
  );
}
