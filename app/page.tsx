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
import { NICHES, suggestQuestions } from "@/lib/niches";
import { auditHookFull, type HookRating } from "@/lib/hook-prompt";

const DURATIONS = [19, 30, 45];
const MCP_KEY_STORAGE = "nvs-mcp-key";

const MCP_HTTP_URL = "https://nirmaanco-video-studio.vercel.app/api/mcp";
const MCP_CONNECT_SCRIPT_URL =
  "https://raw.githubusercontent.com/kaprafoods-sketch/nirmaanco-video-studio/master/scripts/connect-claude-code.sh";
const MCP_CLAUDE_CODE_LOCAL =
  "claude mcp add nirmaanco-video-studio -- npx tsx /absolute/path/to/nirmaanco-video-studio/mcp/server.ts";

// The MCP API key is NEVER hardcoded or fetched from the server: the
// customer pastes their own key once into the Connect panel (stored only in
// their browser's localStorage), and every config/command below is built
// from it. With no key entered, "<your-key>" is emitted as a placeholder.
function mcpConfigJson(key: string) {
  return `{
  "mcpServers": {
    "nirmaanco-video-studio": {
      "url": "${MCP_HTTP_URL}",
      "transport": "http",
      "headers": {
        "Authorization": "Bearer ${key}"
      }
    }
  }
}`;
}

type Step = 1 | 2 | 3 | 4 | 5;

interface JobState {
  status: string;
  progress: number;
  message: string;
  error?: string;
  hint?: string;
  via?: string;
}

interface Still {
  label: string;
  frame: number;
  atSeconds: number;
  url: string;
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // clipboard unavailable — user can select the text manually
        }
      }}
      className="shrink-0 rounded-full border-2 border-paper/40 px-3 py-1 text-xs font-bold text-paper hover:border-paper"
      aria-label={`Copy ${label}`}
    >
      {copied ? "Copied ✓" : "Copy"}
    </button>
  );
}

export default function StudioPage() {
  const [step, setStep] = useState<Step>(1);
  const [question, setQuestion] = useState("");
  const [niche, setNiche] = useState("Science");
  const [suggestOffset, setSuggestOffset] = useState(0);
  const [duration, setDuration] = useState(30);
  // MCP Connect panel — key lives only in this browser (localStorage)
  const [mcpKey, setMcpKey] = useState("");
  const [mcpKeyShown, setMcpKeyShown] = useState(false);
  const [mcpTab, setMcpTab] = useState<"code" | "desktop" | "chatgpt" | "muse">("code");
  const [pasted, setPasted] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [script, setScript] = useState<Script | null>(null);
  const [hookRating, setHookRating] = useState<HookRating | null>(null);
  const [rewriting, setRewriting] = useState(false);
  const [themeId, setThemeId] = useState("flat-2d");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [renderHint, setRenderHint] = useState("");
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<JobState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Review stills (step 3)
  const [stills, setStills] = useState<Still[]>([]);
  const [stillsBusy, setStillsBusy] = useState(false);
  const [stillsError, setStillsError] = useState("");
  const [stillsHint, setStillsHint] = useState("");

  // Caption for the finished video — the customer copies it with the MP4
  // and posts manually. No Instagram automation in this app.
  const [caption, setCaption] = useState("");

  useEffect(() => {
    try {
      setMcpKey(localStorage.getItem(MCP_KEY_STORAGE) ?? "");
    } catch {
      // private mode — nothing persists, the app still works
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // MCP key: pasted by the customer, kept only in their browser. Every
  // copy button below emits its text with this key filled in; with no key
  // entered it emits "<your-key>" as a placeholder instead.
  function saveMcpKey(value: string) {
    setMcpKey(value);
    try {
      if (value.trim()) localStorage.setItem(MCP_KEY_STORAGE, value.trim());
      else localStorage.removeItem(MCP_KEY_STORAGE);
    } catch {
      // ignore
    }
  }

  const mcpKeyValue = mcpKey.trim();
  const mcpKeyDisplay = mcpKeyValue || "<your-key>";
  const mcpCodeCmd = `claude mcp add --transport http nirmaanco-video-studio ${MCP_HTTP_URL} --header "Authorization: Bearer ${mcpKeyDisplay}"`;
  const mcpCodeVerify = "claude mcp list";
  const mcpInstallCmd = `curl -fsSL ${MCP_CONNECT_SCRIPT_URL} | bash`;
  const mcpJson = mcpConfigJson(mcpKeyDisplay);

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
        body: JSON.stringify({ question: question.trim(), duration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Script generation failed.");
      setScript(data.script as Script);
      setHookRating((data.hookRating as HookRating) ?? null);
      setStills([]);
      setStillsError("");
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
    const s = parsePastedScript(pasted, question.trim(), duration);
    setScript(s);
    setHookRating(auditHookFull(s.beats[0].text));
    setStills([]);
    setStillsError("");
    setError("");
    setStep(2);
  }

  function updateBeat(index: number, text: string) {
    if (!script) return;
    const beats = script.beats.map((b, i) => (i === index ? { ...b, text } : b));
    const next = { ...script, beats };
    setScript(next);
    if (index === 0) setHookRating(auditHookFull(text));
  }

  async function rewriteHook() {
    if (!script) return;
    setRewriting(true);
    setError("");
    try {
      const res = await fetch("/api/rewrite-hook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hook: script.beats[0].text,
          question: script.question,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Hook rewrite failed.");
      updateBeat(0, data.hook as string);
      if (data.audit) setHookRating(data.audit as HookRating);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hook rewrite failed.");
    } finally {
      setRewriting(false);
    }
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

  async function fetchStills() {
    if (!script) return;
    setStillsBusy(true);
    setStillsError("");
    setStillsHint("");
    try {
      const res = await fetch("/api/stills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, themeId, duration }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStillsError(data.error ?? "Preview frames could not be rendered here.");
        if (data.hint) setStillsHint(data.hint as string);
        return;
      }
      setStills(data.stills as Still[]);
    } catch (e) {
      setStillsError(e instanceof Error ? e.message : "Preview frames failed.");
    } finally {
      setStillsBusy(false);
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
      setJob({ status: "queued", progress: 0, message: "Render queued.", via: data.via as string | undefined });
      setStep(5);
      setElapsed(0);
      // Prefill the caption for manual posting.
      setCaption(script.question);
      const started = Date.now();
      // Worker jobs take minutes (the worker polls the queue every 5 min),
      // so poll slowly and save Blob read ops. Local/Lambda renders poll fast.
      const pollMs = data.via === "worker" ? 30000 : 2000;
      pollRef.current = setInterval(async () => {
        setElapsed(Math.round((Date.now() - started) / 1000));
        try {
          const r = await fetch(`/api/jobs/${data.jobId}`);
          if (r.status === 404) {
            // The job exists nowhere (not in-memory, not in the Blob queue).
            if (pollRef.current) clearInterval(pollRef.current);
            setJob({
              status: "failed",
              progress: 0,
              message: "Render status is not available on this deployment.",
              error: "Unknown job id — the render was never queued.",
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
      }, pollMs);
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
    setHookRating(null);
    setStills([]);
    setJob(null);
    setJobId("");
    setError("");
    setRenderHint("");
    setElapsed(0);
  }

  const opening = script?.beats[0];
  const rating = hookRating ?? (opening ? auditHookFull(opening.text) : null);
  const selectedTheme = THEMES.find((t) => t.id === themeId);
  const suggestions = suggestQuestions(niche, suggestOffset);
  const steps: [string, string][] = [
    ["1", "Niche + question"],
    ["2", "Story planner"],
    ["3", "Review frames"],
    ["4", "Pick a theme"],
    ["5", "Render MP4"],
    ["6", "Publish"],
  ];

  return (
    <div>
      {/* ============ Connect with MCP — headline feature, top of home ============ */}
      <section className="rounded-3xl bg-ink p-6 text-paper">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-black tracking-tight">Connect with MCP</h2>
          <span className="rounded-full bg-ember px-2 py-0.5 text-xs font-bold text-white">LIVE</span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-paper/80">
          Drive the whole studio from Claude Code, Claude Desktop, Muse or
          ChatGPT — list niches, suggest questions, generate a script, preview
          frames, render, publish or schedule to Instagram. No install needed
          for the hosted server.
        </p>

        {/* ---- Your MCP key (paste once, stays in this browser only) ---- */}
        <div className="mt-4 rounded-2xl border border-paper/20 p-3">
          <label htmlFor="mcp-key" className="text-sm font-bold">
            1 · Paste your MCP API key
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              id="mcp-key"
              type={mcpKeyShown ? "text" : "password"}
              value={mcpKey}
              onChange={(e) => saveMcpKey(e.target.value)}
              placeholder="Your MCP key — from the studio owner"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border-2 border-paper/30 bg-transparent px-3 py-2 font-mono text-sm text-paper placeholder:text-paper/40 focus:border-amber focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setMcpKeyShown((v) => !v)}
              className="shrink-0 rounded-full border-2 border-paper/40 px-3 py-1 text-xs font-bold text-paper hover:border-paper"
            >
              {mcpKeyShown ? "Hide" : "Show"}
            </button>
            {mcpKeyValue && (
              <button
                type="button"
                onClick={() => saveMcpKey("")}
                className="shrink-0 rounded-full border-2 border-paper/40 px-3 py-1 text-xs font-bold text-paper hover:border-paper"
              >
                Forget
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-paper/60">
            Saved only in this browser (localStorage) — it is never sent to
            our server. Every copy button below fills your key in
            automatically. {mcpKeyValue ? (
              <>Key saved — you are ready to connect.</>
            ) : (
              <>No key yet? The copy buttons use <code className="font-mono text-amber">&lt;your-key&gt;</code> as a
              placeholder — replace it with the key the studio owner gave
              you. Without a key the server answers 401.</>
            )}
          </p>
        </div>

        {/* ---- Per-client tabs ---- */}
        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="MCP client">
          {(
            [
              ["code", "Claude Code"],
              ["desktop", "Claude Desktop"],
              ["chatgpt", "ChatGPT"],
              ["muse", "Muse"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mcpTab === id}
              onClick={() => setMcpTab(id)}
              className={`rounded-full border-2 px-4 py-2 text-sm font-bold ${
                mcpTab === id
                  ? "border-amber bg-amber text-ink"
                  : "border-paper/30 text-paper hover:border-paper"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-3">
          {mcpTab === "code" && (
            <>
              <div className="rounded-2xl border border-paper/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">2 · Run this one command in Terminal</p>
                  <CopyBtn text={mcpCodeCmd} label="Claude Code hosted command" />
                </div>
                <code className="mt-1 block overflow-x-auto font-mono text-xs text-amber">
                  {mcpCodeCmd}
                </code>
                <p className="mt-2 text-xs text-paper/60">
                  Then check it worked:{" "}
                  <code className="font-mono text-amber">{mcpCodeVerify}</code>{" "}
                  should list nirmaanco-video-studio. Test it by asking:{" "}
                  &ldquo;List the tools on nirmaanco-video-studio and suggest
                  three questions for the Science niche.&rdquo;
                </p>
              </div>
              <div className="rounded-2xl border border-paper/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">Or — one-line installer (Mac / Linux)</p>
                  <CopyBtn text={mcpInstallCmd} label="One-line installer command" />
                </div>
                <code className="mt-1 block overflow-x-auto font-mono text-xs text-amber">
                  {mcpInstallCmd}
                </code>
                <p className="mt-2 text-xs text-paper/60">
                  It asks for your key (typed hidden) and runs the command
                  above for you. The key is never in the script and never
                  leaves your machine — it goes straight to{" "}
                  <code className="font-mono text-amber">claude mcp add</code>.
                </p>
              </div>
              <div className="rounded-2xl border border-paper/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">Local stdio — for instant rendering over MCP</p>
                  <CopyBtn text={MCP_CLAUDE_CODE_LOCAL} label="Claude Code local command" />
                </div>
                <code className="mt-1 block overflow-x-auto font-mono text-xs text-amber">
                  {MCP_CLAUDE_CODE_LOCAL}
                </code>
                <p className="mt-2 text-xs text-paper/60">
                  The hosted server queues renders for the worker (5–8
                  minutes). Run the server locally for instant rendering.
                  No API key needed for the local server.
                </p>
              </div>
            </>
          )}

          {mcpTab === "desktop" && (
            <div className="rounded-2xl border border-paper/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">2 · Paste this into your Claude Desktop config</p>
                <CopyBtn text={mcpJson} label="Claude Desktop config" />
              </div>
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs text-amber">{mcpJson}</pre>
              <p className="mt-2 text-xs text-paper/60">
                Config file — macOS:{" "}
                <code className="font-mono text-amber">~/Library/Application Support/Claude/claude_desktop_config.json</code>
                {" "}· Windows:{" "}
                <code className="font-mono text-amber">%APPDATA%\Claude\claude_desktop_config.json</code>
                . Add the block under <code className="font-mono text-amber">mcpServers</code>,
                save, then restart Claude Desktop.
              </p>
            </div>
          )}

          {mcpTab === "chatgpt" && (
            <div className="rounded-2xl border border-paper/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">2 · Add the server in ChatGPT</p>
                <CopyBtn text={MCP_HTTP_URL} label="MCP server URL" />
              </div>
              <code className="mt-1 block overflow-x-auto font-mono text-xs text-amber">
                {MCP_HTTP_URL}
              </code>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-paper/80">
                <li>Open ChatGPT on the web → Plugins → + → Add custom MCP server.</li>
                <li>Paste the URL above and create it as a plugin.</li>
                <li>Pick the auth option it offers (OAuth / no authentication).</li>
              </ol>
              <p className="mt-2 text-xs text-paper/60">
                Remote servers only, web only — no MCP in the mobile apps.
                Full write tools need a Business / Enterprise / Edu plan —
                Pro gets read/fetch only (browse and generate, no render or
                publish). Free, Go and Plus cannot add custom servers.
              </p>
              <p className="mt-2 text-xs text-paper/60">
                Heads-up: the hosted server currently requires an API key,
                and ChatGPT cannot send a custom header — so ChatGPT will
                get a 401 until OAuth lands. Use the web UI or Claude Code /
                Muse for now.
              </p>
            </div>
          )}

          {mcpTab === "muse" && (
            <div className="rounded-2xl border border-paper/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">2 · Paste this into your Muse MCP config</p>
                <CopyBtn text={mcpJson} label="Muse config" />
              </div>
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs text-amber">{mcpJson}</pre>
              <p className="mt-2 text-xs text-paper/60">
                Add the block under <code className="font-mono text-amber">mcpServers</code> in
                your Muse config, then restart Muse. Test it by asking:{" "}
                &ldquo;List the tools on nirmaanco-video-studio.&rdquo;
              </p>
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-paper/60">
          Full setup doc:{" "}
          <a
            className="font-bold text-amber underline"
            href="https://github.com/kaprafoods-sketch/nirmaanco-video-studio/blob/master/docs/mcp-setup.md"
            target="_blank"
            rel="noreferrer"
          >
            docs/mcp-setup.md
          </a>
        </p>
      </section>

      {/* steps header */}
      <ol className="mt-8 flex flex-wrap gap-2 text-sm font-bold">
        {steps.map(([n, label]) => (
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

      {/* ============ STEP 1 — niche first, then question ============ */}
      {step === 1 && (
        <section className="mt-8">
          <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            Pick a niche.
            <br />
            <span className="text-ember">Ask one question.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-lg text-ink/70">
            Choose what your video is about first — the app suggests questions
            for that niche. Pick one, or type your own. The theme comes only
            after the script is ready.
          </p>

          <h2 className="mt-8 text-base font-black">Your niche</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.keys(NICHES).map((n) => (
              <button
                key={n}
                onClick={() => {
                  setNiche(n);
                  setSuggestOffset(0);
                }}
                className={`rounded-full border-2 px-4 py-2 text-sm font-bold ${
                  niche === n ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ember"
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">Questions in {niche}:</span>
            <button
              onClick={() => setSuggestOffset((o) => o + 3)}
              className="rounded-full border-2 border-ink/20 px-3 py-1 text-sm font-bold hover:border-ember hover:text-ember"
            >
              More ideas ↻
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((q) => (
              <button
                key={q}
                onClick={() => setQuestion(q)}
                className="rounded-full border border-amber bg-amber/15 px-3 py-1 text-left text-sm font-semibold hover:border-ember hover:text-ember"
              >
                {q}
              </button>
            ))}
          </div>

          <label className="mt-8 block text-sm font-bold">Your question</label>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={2}
            placeholder="Why do many Indian trains have a big X on the last coach?"
            className="mt-2 w-full rounded-2xl border-2 border-ink p-4 text-lg outline-none focus:border-ember"
          />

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
            {/* Path A: generate the script — no key needed */}
            <div className="rounded-3xl border-2 border-ink p-6">
              <h2 className="text-xl font-black">Generate the script</h2>
              <p className="mt-2 text-sm text-ink/70">
                Script generation is included — no key needed. The script is
                written for you and the Opening hook is rated on the spot.
              </p>
              <button
                onClick={generateScript}
                disabled={busy}
                className="mt-4 w-full rounded-full bg-ink py-3 font-bold text-white hover:bg-ember disabled:opacity-50"
              >
                {busy ? "Writing your script…" : "Generate script →"}
              </button>
              <p className="mt-3 text-xs text-ink/50">
                Prefer your own words? Paste a script instead — see the box
                on the right.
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

      {/* ============ STEP 2 — story planner + hook rating ============ */}
      {step === 2 && script && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Your script, scene by scene</h1>
          <p className="mt-3 text-lg text-ink/70">
            {script.question} · {totalWords(script)} words · {duration}s ·{" "}
            <button onClick={() => changeDuration(duration === 30 ? 19 : duration === 19 ? 45 : 30)} className="font-bold text-ember underline">
              change length ({duration}s)
            </button>
          </p>

          {/* Hook rating — viral-hooks AUDIT mode as the rater */}
          {rating && (
            <div className="mt-6 rounded-3xl border-2 border-ink bg-amber/15 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-black">Hook rating — Opening beat (0–3s)</h2>
                <span className="rounded-full bg-ink px-4 py-1 text-sm font-black text-white">
                  {rating.score}/4 · {rating.verdict === "good" ? "Ready to ship" : "Rewrite the hook"}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink/70">{rating.verdictText}</p>
              <ul className="mt-3 space-y-2 text-sm">
                {rating.checks.map((c) => (
                  <li key={c.killer} className="flex gap-2">
                    <span className={c.pass ? "font-black text-green-700" : "font-black text-ember"}>
                      {c.pass ? "✓ Pass" : "✗ Flagged"}
                    </span>
                    <span>
                      <strong>{c.killer}:</strong> {c.note}{" "}
                      {!c.pass && c.offending && (
                        <span className="rounded bg-ember/15 px-1 font-mono text-xs">
                          “{c.offending}”
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {rating.verdict === "bad" && (
                <div className="mt-4 rounded-2xl bg-paper p-4">
                  <p className="text-sm">
                    <strong>How to fix it:</strong> {rating.rewriteHint}
                  </p>
                  <button
                    onClick={rewriteHook}
                    disabled={rewriting}
                    title="Rewrite the hook"
                    className="mt-3 rounded-full bg-ink px-5 py-2 font-bold text-white hover:bg-ember disabled:opacity-40"
                  >
                    {rewriting ? "Rewriting…" : "Rewrite hook"}
                  </button>
                </div>
              )}
            </div>
          )}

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
              disabled={busy}
              title="Regenerate"
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember disabled:opacity-40"
            >
              {busy ? "Regenerating…" : "Regenerate"}
            </button>
            <button
              onClick={() => {
                setStep(3);
                if (stills.length === 0 && !stillsBusy) fetchStills();
              }}
              className="rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-ember"
            >
              Script looks good — review the look →
            </button>
          </div>
          {error && (
            <p className="mt-6 rounded-2xl bg-ember/10 p-4 font-semibold text-ember">{error}</p>
          )}
        </section>
      )}

      {/* ============ STEP 3 — review frames (Remotion stills) ============ */}
      {step === 3 && script && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Review before you finalize</h1>
          <p className="mt-3 text-lg text-ink/70">
            These are the first frames of your video — the look, the character,
            the captions. Approve them, or go back and change the script. This
            is a stills preview, not a full render. Preview uses the 2D Flat
            look; you pick the final theme next.
          </p>

          {stillsBusy && <p className="mt-6 text-ink/70">Rendering preview frames…</p>}

          {stills.length > 0 && (
            <div className="mt-6 grid gap-4 rounded-3xl bg-ink p-4 sm:grid-cols-3">
              {stills.map((s) => (
                <figure key={s.frame} className="overflow-hidden rounded-2xl bg-paper">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt={`${s.label} frame at ${s.atSeconds}s`} className="aspect-[9/16] w-full object-cover" />
                  <figcaption className="p-3 text-sm font-bold">
                    {s.label} · {s.atSeconds}s
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {stillsError && (
            <div className="mt-6 rounded-3xl border-2 border-ink/20 p-5">
              <p className="font-bold text-ember">{stillsError}</p>
              {stillsHint && (
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-ink p-4 font-mono text-sm text-paper">
                  {stillsHint}
                </pre>
              )}
              <p className="mt-3 text-sm text-ink/70">
                You can still review the live preview below — it plays in your
                browser with no server render needed.
              </p>
              <div
                className="mx-auto mt-4 overflow-hidden rounded-2xl border-2 border-ink"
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
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => setStep(2)}
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
            >
              ← Back to script
            </button>
            {stills.length === 0 && !stillsBusy && (
              <button
                onClick={fetchStills}
                className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
              >
                Render preview frames
              </button>
            )}
            <button
              onClick={() => setStep(4)}
              className="rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-ember"
            >
              Look approved — pick a theme →
            </button>
          </div>
        </section>
      )}

      {/* ============ STEP 4 — theme picker (AFTER script) ============ */}
      {step === 4 && script && (
        <section className="mt-8">
          <h1 className="text-4xl font-black tracking-tight">Pick a theme</h1>
          <p className="mt-3 text-lg text-ink/70">
            The script stays the same — only the look changes. Pick one, then
            review the live preview before you render.
          </p>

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
              onClick={() => setStep(3)}
              className="rounded-full border-2 border-ink px-5 py-3 font-bold hover:border-ember hover:text-ember"
            >
              ← Back to review
            </button>
            <button
              onClick={startRender}
              disabled={busy}
              className="rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-ember disabled:opacity-50"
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

      {/* ============ STEP 5 — render status ============ */}
      {step === 5 && (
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
                  className="h-full rounded-full bg-ember"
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
                    className="mt-6 inline-block rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-ember"
                  >
                    Download MP4 (1080×1920)
                  </a>
                  <div className="mt-6">
                    <label className="block text-sm font-bold">Caption — copy it with the video</label>
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      rows={2}
                      placeholder="Caption with #hashtags inline"
                      className="mt-2 w-full rounded-xl border-2 border-ink/30 p-3 text-sm outline-none focus:border-ember"
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(caption).catch(() => {});
                      }}
                      className="mt-2 rounded-full border-2 border-ink px-4 py-2 text-sm font-bold hover:border-ember hover:text-ember"
                    >
                      Copy caption
                    </button>
                  </div>
                  <p className="mt-4 text-sm text-ink/60">
                    Post it yourself: download the MP4, copy the caption,
                    add trending audio in-app after you post. No automation —
                    no Instagram connect, no Meta developer app needed.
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
                  {job.via === "worker"
                    ? `Still waiting after ${elapsed}s — your video is queued for the render worker, which picks up jobs every few minutes. A video usually takes 5–8 minutes this way.`
                    : `Still rendering after ${elapsed}s — a 30s video usually takes 1–3 minutes on a local machine. If this deployment cannot render, the job will fail with the local command instead of hanging.`}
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
          <li>Pick a niche, ask one question — nothing else on the first screen.</li>
          <li>Claude writes a 5-beat script (Opening / Build / Reaction / Answer / End), or you paste your own. The hook is rated on the four killers.</li>
          <li>Review 2–3 preview frames before you finalize.</li>
          <li>You pick a theme — only after the script is ready.</li>
          <li>Remotion renders a 1080×1920 MP4 with word-by-word captions. No audio baked in.</li>
          <li>Download the MP4 + caption and post it yourself on Instagram — no automation, no Meta app needed.</li>
        </ol>
        <p className="mt-3 text-xs text-paper/60">
          Your Anthropic key never leaves your browser except to Anthropic, for
          that one request. No install needed — everything runs in the browser
          plus our server. Connect any MCP client from the panel at the top.
        </p>
      </section>
    </div>
  );
}
