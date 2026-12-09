# Nirmaanco Video Studio

**One question → 5-beat cartoon script → theme → MP4.**

A BYOAI (bring your own AI) cartoon-short generator. The customer types one
question, Claude writes a scene-by-scene script, the customer picks a theme
**only after the script is ready**, and Remotion renders a 1080×1920 MP4 with
word-by-word captions. No audio is baked in — the user adds trending audio
in-app, the same rule as Nirmaanco production.

End users need **nothing installed** — everything runs in the browser plus our
server. No npm, no Node on their machine.

- Live: _URL added after first deploy — see below_
- Repo: https://github.com/kaprafoods-sketch/nirmaanco-video-studio

## The flow (fixed order — do not reorder)

1. **Ask a question.** The first screen is just the question input (+ video
   length: 19 / 30 / 45s, default 30s). Pick a niche first — Science, Tech &
   AI, Money & Business, Health & Body, Space — each ships 3 question
   suggestions. No theme picker here.
2. **Script, scene by scene.** Either generate with Claude (user pastes their
   own Anthropic key) or paste a script copied from ChatGPT / Claude / Muse
   chat — no key needed. The script is editable beat by beat. The Opening
   beat gets a **hook rating (x/5)** from the viral-hooks checklist.
3. **Pick a theme — only now.** 6 starter themes (2D Flat, Anime Pop,
   Doodle Sketch, Clay Play, Pixel Retro, Minimal Clean). The script never
   changes when the theme changes. **Review step:** a live preview plays the
   real composition in the browser (Remotion Player) — check the Opening,
   Reaction and End frames before rendering. Cast and stage stay minimal on
   purpose: one character, one scene, the question does the work.
4. **Render MP4.** Job status polling + MP4 download. 1080×1920, 30fps,
   word-by-word captions, no baked audio.

## Connect your AI (BYOAI — prominent on the home page)

| Option | Status |
|---|---|
| Claude — paste your own Anthropic API key | **Live now** (key stays in your browser only) |
| ChatGPT / Muse chat — paste your own script | **Live now** (no key needed) |
| MCP connect — Claude Code, ChatGPT, Muse plan | Coming soon (connect once, generate without pasting keys) |

## The script: 5 beats

| Beat | Time (30s) | Job |
|---|---|---|
| Opening | 0–3s | Hook — topic + curiosity, under 10 words |
| Build | 3–8s | Ask the question out loud |
| Reaction | 8–11s | One quick funny surprise |
| Answer | 11–16s | The one fact to remember |
| End | 16–19s | Takeaway + smile, one short line |

Total: 35–60 words, 2 key points max. This is the Nirmaanco cartoon-shorts
flow (see Motion Studio's `assets/cartoon-data.js` for the reference stories).

## Hook engine (do not invent a different formula)

Script generation uses the **`viral-hooks`** skill as its hook engine and
**`reels-scripting`** for scene-by-scene structure:

- **Four Hook Killers** — Delay, Confusion, Irrelevance, Disinterest. The
  Opening beat must pass all four.
- Topic clarity in the first 1–2 seconds; you/your framing around a felt
  pain; A-vs-B contrast that opens a real question.
- **Banned openers** — "Let me explain", "let's talk about", "Story time:",
  "POV:", "Nobody talks about this", "you won't believe", a CTA as the
  opener, and the rest. Listed in full in `templates/prompt-pack.md`.
- **5-point checklist** before a hook ships (shown live in the UI next to
  the Opening beat).
- Hook under 10 words, never opens with "I", spoken language, Hinglish-friendly.
- The canonical prompt lives in `templates/prompt-pack.md`; the code copy in
  `lib/hook-prompt.ts` must stay in sync with it.

## BYOAI — how keys work

- The user pastes their own Anthropic API key in the browser. It is kept in
  **their browser's localStorage only** and sent with each generate request.
- The server uses it for that one request and never stores, logs or writes it.
- A server-side `ANTHROPIC_API_KEY` env var is an optional fallback for the
  owner testing the app. No key anywhere in the repo — `.env.example` only.
- "Paste your own script" needs no key at all.

## Architecture

```
Browser (Next.js App Router)
  Step 1  question input ──────────────┐
  Step 2  script editor + hook audit   │  localStorage: user's key only
  Step 3  theme picker (6 themes)      │
  Step 4  render status polling        │
                                       ▼
API routes (Node runtime)
  POST /api/generate-script ──► Anthropic Messages API (claude-sonnet-4-5)
                                  system prompt = templates/prompt-pack.md
  POST /api/render ───────────► job store (in-memory) + render engine
  GET  /api/jobs/[id] ────────► job status (polling)
  GET  /api/jobs/[id]/download ► MP4 bytes

Render engine (lib/render.ts)
  1. Remotion Lambda — if REMOTION_LAMBDA_FUNCTION_NAME is set
  2. Local renderMedia — needs Chrome on the server machine
  3. Honest failure — fast error + local command, never a hang

Remotion composition (remotion/)
  CartoonShort: 1080x1920, 30fps, SVG character, per-beat camera scale,
  word-by-word captions, progress bar, theme palettes from lib/themes.ts

Storage
  Templates + prompt pack: templates/ (themes.json, prompt-pack.md)
  Renders: OS tmp dir (local) / Lambda S3 bucket (cloud). No DB in v1.
```

## Rendering — read this before assuming it works on Vercel

**Vercel serverless cannot render a video.** No Chrome executable, 10s
function limit, and a 30s 1080×1920 render takes 1–3 minutes. The deployed
app therefore:

- runs script generation, editing and theme picking fully (those work live);
- refuses a render up front with HTTP 501 + the exact local command when
  the server has no Chrome and no Lambda function — it never creates a job
  that could hang, and never claims a render worked when it did not.
  (Serverless invocations also do not share the in-memory job store, so a
  job created in one request could not be polled by the next.)

Real render paths:

```sh
# Local (works today — verified on the dev VM)
npm install
npm run render -- --script samples/train-x.json --theme flat-2d --duration 30 --out out/train-x.mp4

# Remotion Studio preview (no MP4, live preview in browser)
npm run remotion
```

**Production cloud rendering = Remotion Lambda** (needs the owner's AWS
account — see "What still needs Jatin" below):

```sh
npm run lambda:deploy   # prints function name + region
# then set REMOTION_LAMBDA_FUNCTION_NAME / REMOTION_LAMBDA_REGION (+ AWS keys)
# as Vercel env vars. /api/render will use Lambda automatically.
```

## Cost notes (per 30-second cartoon short, rough)

| Piece | Cost |
|---|---|
| Claude script (BYOAI — user pays Anthropic) | ~₹2 |
| Remotion render (Lambda, 1080×1920) | ~₹5–9 |
| Storage / bandwidth | < ₹1 |
| **Total** | **~₹7–12 per video** |

How to cut it: cache scripts (never regenerate the same question), reuse
one Remotion composition across themes, render previews at lower resolution,
batch renders, archive old MP4s. Measure one Lambda render before fixing
subscription prices — the numbers above are estimates, not a quote.

## Run it locally

```sh
git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio
cd nirmaanco-video-studio
npm install
cp .env.example .env.local   # optional; BYOAI needs no server key
npm run dev                  # http://localhost:3000
```

## Deploy (Vercel, no `vercel login` — it fails on this VM)

```sh
python3 deploy/vercel-deploy.py
```

Uploads the source via the Vercel REST API (custom token connector) and lets
Vercel auto-detect Next.js. If the deployment lands as static instead of
running the build, re-run with `--with-builds`. New project
`nirmaanco-video-studio` — never reuse the motion-studio or social-studio
projects.

## What still needs Jatin

- **AWS account for cloud rendering** — Remotion Lambda (`npm run
  lambda:deploy`) needs his AWS keys. Until then, renders work locally only
  and the live site says so honestly.
- **MCP connect** — Claude Code / ChatGPT / Muse plan connect (so customers
  generate without pasting keys) is designed, not built. Needs the OAuth /
  MCP details for each provider.
- **Instagram publishing** — connect + direct upload + schedule + comments
  via the cheapest third-party integration, free tier at the start. No direct
  Meta integration planned. Needs the provider pick (e.g. Buffer / Later /
  Metricool free tier) before building.
- **Nothing else for v1.** No Anthropic key of his is needed anywhere — users
  bring their own. No payments wired (pricing page is a placeholder).
- Optional later: a custom domain, a real database for job history (v1 uses
  an in-memory job store — jobs vanish on server restart), Vercel Blob/S3
  for durable MP4 downloads.
