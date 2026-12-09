# Nirmaanco Video Studio

**One question → 5-beat cartoon script → theme → MP4.**

A BYOAI (bring your own AI) cartoon-short generator. The customer types one
question, Claude writes a scene-by-scene script, the customer picks a theme
**only after the script is ready**, and Remotion renders a 1080×1920 MP4 with
word-by-word captions. No audio is baked in — the user adds trending audio
in-app, the same rule as Nirmaanco production.

End users need **nothing installed** — everything runs in the browser plus our
server. No npm, no Node on their machine.

- Live: https://nirmaanco-video-studio.vercel.app
- Repo: https://github.com/kaprafoods-sketch/nirmaanco-video-studio

## The flow (fixed order — do not reorder)

1. **Niche + question.** Pick a niche first — Science, Tech & AI, Money &
   Business, Health & Body, Space — the app suggests questions for that
   niche (refresh for more), or the user types their own. Video length:
   19 / 30 / 45s, default 30s. No theme picker here.
2. **Story planner.** Either generate with Claude (user pastes their own
   Anthropic key) or paste a script copied from ChatGPT / Claude / Muse
   chat — no key needed. The script is editable beat by beat. The Opening
   beat gets a **hook rating (0–4)** from the viral-hooks AUDIT mode: each
   of the four killers passes or flags with the exact offending words
   quoted, plus a verdict and a one-click rewrite when it fails.
3. **Review frames.** 2–3 preview frames (first frame, mid-hook, answer
   beat) rendered as Remotion stills — approve the look or go back and
   change the script/theme. Stills only, never a full render for preview.
4. **Pick a theme — only now.** 6 starter themes (2D Flat, Anime Pop,
   Doodle Sketch, Clay Play, Pixel Retro, Minimal Clean). The script never
   changes when the theme changes. A live preview plays the real
   composition in the browser (Remotion Player). Cast and stage stay
   minimal on purpose: one character, one scene, the question does the work.
5. **Render MP4.** Job status polling + MP4 download. 1080×1920, 30fps,
   word-by-word captions, no baked audio.
6. **Publish to Instagram.** Connect Instagram (provider OAuth, no Meta
   app), publish the Reel now or schedule it, and read + reply to comments
   — all in the app. Nothing publishes without the user clicking Publish /
   Schedule on this screen.

## Connect with MCP — headline feature, top of the home page

The app exposes its own MCP server (Node + `@modelcontextprotocol/sdk`),
so any user can drive the studio from Claude Code, Claude Desktop, Muse or
ChatGPT. **One-click connect:** the home-page Connect panel takes the
customer's API key once (stored only in their browser) and emits
copy-ready configs per client — Claude Code command, Claude Desktop /
Muse JSON, ChatGPT steps — with the key already filled in, plus a
one-line Mac installer (`scripts/connect-claude-code.sh`, prompts for the
key, never embeds it). No key value is ever served by the site.

- **Hosted (Streamable HTTP):** `https://nirmaanco-video-studio.vercel.app/api/mcp`
  — Claude Code: `claude mcp add --transport http nirmaanco-video-studio https://nirmaanco-video-studio.vercel.app/api/mcp --header "Authorization: Bearer <key>"`
- **Local (stdio):** `npm run mcp:stdio` — `mcp/server.ts`. Use this for
  real rendering over MCP (the hosted server cannot render — see below).
- **Tools (studio-internal only):** `list_niches`, `suggest_questions`,
  `generate_script` (5-beat + hook rating, BYOAI key per call),
  `list_themes`, `preview_frames` (2–3 review JPEGs before the render),
  `start_render`, `get_job_status`, `get_download_url`,
  `publish_instagram` (publish now, requires `approved: true`),
  `schedule_instagram` (requires `approved: true`), `list_scheduled_posts`.
- **Auth (optional, off unless configured):** set `MCP_API_KEYS` in env to a
  comma-separated list of per-customer keys; clients then send
  `Authorization: Bearer <key>` (Claude Code: `--header "Authorization:
  Bearer <key>"`). With no keys set the endpoint is open — set keys in
  production before enabling Instagram publishing. OAuth is the follow-up.
- **Client differences (honest):** Claude Code, Claude Desktop and Muse
  connect to remote MCP servers directly, with the API key in the header /
  config. **ChatGPT connects via Plugins → Add custom MCP server**
  (remote HTTPS, web only): full read + write tools need a Business /
  Enterprise / Edu plan; Pro gets read/fetch only; Free, Go and Plus
  cannot add custom servers. With key auth enabled, ChatGPT cannot send a
  custom header, so it gets a 401 until OAuth lands. Full setup doc:
  `docs/mcp-setup.md`. No unofficial wrappers or browser automation are
  used to fake any connection.

## Connect your AI (BYOAI — prominent on the home page)

| Option | Status |
|---|---|
| Claude — paste your own Anthropic API key | **Live now** (key stays in your browser only) |
| ChatGPT / Muse chat — paste your own script | **Live now** (no key needed) |
| MCP connect — Claude Code, Muse, ChatGPT | **Live now** (hosted HTTP + local stdio; ChatGPT limited — see above) |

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
- **5-point checklist** in the system prompt before a hook ships.
- **Hook rating (AUDIT mode, shown in the UI):** the Opening beat is scored
  on the four killers — pass or flag with the exact offending words quoted —
  overall score 0–4, verdict good/bad, and a rule-based rewrite hint plus a
  one-click "Rewrite hook with Claude" button when it fails. Implemented in
  `lib/hook-prompt.ts` (`auditHookFull`) and `POST /api/rewrite-hook`.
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
  Step 1  niche + question ──────────┐
  Step 2  story planner + hook rating│  localStorage: user's key only,
  Step 3  review frames (stills)     │  + Zernio profile/account ids
  Step 4  theme picker (6 themes)    │
  Step 5  render status polling      │
  Step 6  Instagram publish/schedule │
  Top     Connect with MCP panel     │
                                     ▼
API routes (Node runtime)
  POST /api/generate-script ──► Anthropic Messages API (claude-sonnet-4-5)
                                  system prompt = templates/prompt-pack.md
  POST /api/rewrite-hook ─────► Anthropic (rewrite a failing hook)
  POST /api/stills ───────────► Remotion stills (2–3 preview frames)
  GET  /api/stills/[id]/[i] ──► one JPEG still
  POST /api/render ───────────► job store (in-memory local / Blob queue on
                                  Vercel — the VM worker picks it up) + render engine
  GET  /api/jobs/[id] ────────► job status (polling; in-memory, then Blob)
  GET  /api/jobs/[id]/download ► MP4 bytes (local) or Blob redirect (worker)
  POST /api/worker/job ───────► VM render worker's write-back route
                                  (claim / complete / fail, WORKER_SECRET auth)
  POST /api/mcp ──────────────► MCP server (Streamable HTTP, same tools
                                  as the stdio server in mcp/server.ts)
  POST /api/social/connect ───► provider OAuth URL (Zernio)
  GET  /api/social/callback ──► back to studio with accountId
  POST /api/social/publish ───► publish now / schedule via provider
  GET  /api/social/scheduled ─► scheduled posts (store)
  GET/POST /api/social/comments ► view + reply to comments
  POST /api/social/publish-due ► cron: sync due schedules' status

Render engine (lib/render.ts)
  1. Remotion Lambda — if REMOTION_LAMBDA_FUNCTION_NAME is set
  2. Local renderMedia — needs Chrome on the server machine
  3. VM render worker — on Vercel, jobs queue in Blob (lib/blob-jobs.ts)
     and a worker on the dev VM renders them (see below)
  4. Honest failure — fast error + local command, never a hang

MCP (lib/mcp-tools.ts — one server, two transports)
  mcp/server.ts (stdio, `npm run mcp:stdio`) + POST /api/mcp (HTTP)
  Tools: list_niches, suggest_questions, generate_script, list_themes,
  preview_frames, start_render, get_job_status, get_download_url,
  publish_instagram (requires approved=true), schedule_instagram
  (requires approved=true), list_scheduled_posts. Optional API-key auth
  via MCP_API_KEYS env (see docs/mcp-setup.md).

Instagram (lib/social/ — provider interface, swappable)
  Current provider: Zernio (API v2, https://api.zernio.com/v2).
  lib/social/zernio.ts implements connect / publish / schedule /
  comments. Swap by implementing SocialProvider and setting
  SOCIAL_PROVIDER. See "Instagram" below.

Remotion composition (remotion/)
  CartoonShort: 1080x1920, 30fps, SVG character, per-beat camera scale,
  word-by-word captions, progress bar, theme palettes from lib/themes.ts

Storage
  Templates + prompt pack: templates/ (themes.json, prompt-pack.md)
  Renders: OS tmp dir (local) / Lambda S3 bucket (cloud) / Vercel Blob
    store `nvs-render-queue` (VM worker jobs — jobs/*.json, queue.json,
    renders/*.mp4; see lib/blob-jobs.ts).
  Scheduled posts: data/scheduled-posts.json (file, local) with an
  in-memory fallback on serverless — same limit as the job store.
```

## Instagram — Reels publish + schedule + comments (via Zernio)

**No direct Meta Graph API integration, by design.** Jatin does not want
the Meta developer app / app-review hassle, so the app publishes through a
third-party API-first provider. The end user connects Instagram via the
provider's OAuth only — no Meta app setup for Jatin or for them.

### Provider choice — price comparison (checked live 2026-12-09)

Deciding rule: **cheapest, preferably FREE.** Requirement: Instagram Reels
publishing + scheduling + comments (view + reply), all via API.

| Provider | Free tier? | Comments via API? | Cheapest plan covering all three via API |
|---|---|---|---|
| **Zernio ✅ (picked)** | **Yes — first 2 accounts free forever, no card, unlimited posts, all features** | **Yes** | **$0** (then $6/acct 3–10, $3 11–100, $1 101+) |
| Ayrshare | No — 28-day trial only | Yes | Premium $149/mo; Launch $299/mo for end-user use |
| Blotato | No — 7-day trial, excludes API | Yes | Solo $29/mo — cheapest *paid* verified option |
| Buffer | Yes — 3 channels, 10 scheduled/channel | **No, at any price** (help centre: API cannot read/reply to comments) | None — fails the comments requirement |
| Later | No free plan on pricing page | No (no public publishing API) | None |
| Metricool | Yes — 1 brand, 20 posts/mo | Not verified via API | Advanced $67/mo / $53 annual (API only there) |
| Postiz | No free cloud (self-host free, but needs your own Meta app — fails the brief) | Not verified | Standard $29/mo / $23 annual *if* confirmed |
| SocialPilot | No — 14-day trial | No API except Enterprise (contact sales) | None at a published price |
| Publer | Yes — 3 accts, 10 scheduled/acct | Not verified | Business $10/acct/mo *if* confirmed |

Full report with sources: the comparison was done live on official
pricing/docs pages on 2026-12-09 (Later / SocialBee / Sendible /
ContentStudio prices came from secondary summaries citing official pages —
re-check before paying). Runner-up if Zernio is rejected on vendor risk:
**Blotato Solo $29/mo**.

**Zernio free-tier limits (honest):** first 2 connected Instagram accounts
free forever, no credit card, unlimited posts, every feature, 60 req/min.
Comment replies are free and never count toward the 10,000 outbound
messages/mo. Instagram's own limits still apply to every provider:
Business/Creator account only (personal accounts cannot post via API), 100
posts per rolling 24h, Reels max 15 min / 300 MB, comment lists can lag new
comments by up to 10 minutes.

**Risks to know:** Zernio is young/small (2025 rebrand of Late /
getlate.dev, 1–10-person team per secondary reviews) — mitigation: free
tier means zero sunk cost, and the code sits behind a thin provider
interface (`lib/social/`) so swapping to Blotato later is a contained
change. API v1 is supported until **2027-03-07**; this app builds on **API
v2** (`https://api.zernio.com/v2`, same key). The connect + comments paths
were mapped from the v1 docs + the official v2 migration guide
(docs.zernio.com/resources/migrations/migrating-from-v1) — confirm them
against the live v2 spec when the first API key is created; no key exists
yet, so no live Zernio call has been made.

### Setup (owner)

1. Sign up at https://zernio.com (no card for the first 2 accounts).
2. Create an API key: Dashboard → API Keys (shown once). Set it as the
   server env var `ZERNIO_API_KEY`. Never ship it in the browser bundle.
3. Optional: `SOCIAL_PROVIDER=zernio` (default), `CRON_SECRET` for the
   publish-due cron.
4. End users connect from step 6: the app creates one Zernio profile per
   user, redirects them to Zernio's OAuth (`instagram_login`, no Facebook
   Page needed), and stores the returned `accountId` in their browser.

### How scheduling works

Step 6's Schedule button is the approval — nothing is ever published or
scheduled without the user clicking it on a video they just reviewed, and
the store records `approvedAt`. The provider publishes at the due time
(`scheduledFor` + `timezone: Asia/Kolkata`); the app's store
(`data/scheduled-posts.json`) is the audit trail + list UI, and
`/api/social/publish-due` (Vercel Cron, daily) syncs due posts' live status.

### What is NOT live yet

No `ZERNIO_API_KEY` exists yet, so the connect / publish / schedule /
comments calls have **not been run against the real Zernio API** — the code
is written to the documented v2 endpoints and fails with a clear setup
message until the key is set. First live test (owner): set the key, connect
one Instagram Business/Creator account, publish a test Reel, confirm the
v2 connect/comments paths match the live spec.

## Design system

`design-system/MASTER.md` — token system (Nirmaanco palette: Ember
`#FF3300`, Ink `#111111`, Paper `#FFFFFF`, Amber `#FFB020`), deliberate
non-generic choices (no cream+terracotta default, no identical cards, no
ALL-CAPS eyebrow labels, one memorable element: the hook-rating stamp),
accessibility rules (4.5:1 body contrast — primary buttons are ink, never
white-on-ember; 44px touch targets; visible focus; reduced motion
respected; status never colour-only). Tokens live as CSS variables in
`app/globals.css` and Tailwind colours in `tailwind.config.ts`.

**Honest note:** the `ui-ux-pro-max` skill's search tool (`--design-system`
query) is not installed (only `SKILL.md` exists), so the design system was
built from that skill's published priority rules + the `frontend-design`
process, not from a tool-generated match. Noted in MASTER.md.

## Rendering — read this before assuming it works on Vercel

**Vercel serverless cannot render a video.** No Chrome executable, 10s
function limit, and a 30s 1080×1920 render takes 1–3 minutes. The deployed
app therefore:

- runs script generation, editing and theme picking fully (those work live);
- queues the render for the **VM render worker** (see below) when the Blob
  queue is configured — the worker picks up jobs every few minutes, so a
  video is usually ready 5–8 minutes after the click. The site says so
  while waiting, and polls slowly (30s) to stay inside the Blob op budget.
- refuses a render up front with HTTP 501 + the exact local command only
  when the server has no Chrome, no Lambda function AND no Blob queue — it
  never creates a job that could hang, and never claims a render worked
  when it did not.

### VM render worker (no AWS)

`POST /api/render` on Vercel writes `jobs/<id>.json` (status `queued`) to
the Vercel Blob store `nvs-render-queue` and appends the id to `queue.json`
(`lib/blob-jobs.ts`). A worker on the dev VM (`~/workspace/nvs-render-worker/`,
`worker.mjs`) polls the queue every 5 minutes, claims the job via
`POST /api/worker/job`, renders with local Chrome, verifies the MP4 with
`ffprobe`, and reports back through the same route — which stores
`renders/<id>.mp4` in Blob and marks the job `ready`. Full details, limits
(Blob Hobby op budget ≈ 100 renders/month, one render at a time) and the
restart procedure are in `~/workspace/nvs-render-worker/README.md`.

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

- **AWS account for cloud rendering (optional now, not a blocker)** —
  Remotion Lambda (`npm run lambda:deploy`) needs his AWS keys and would
  make renders instant. Until then the VM render worker handles cloud
  renders (5–8 minutes each, ~100/month on the Blob Hobby budget) — the
  live site queues instead of refusing.
- **Zernio API key for Instagram publishing** — free signup at zernio.com
  (first 2 accounts free, no card); create a key and set `ZERNIO_API_KEY`
  on the server. Until then the Publish step shows a clear setup message
  instead of pretending to work. First live test after the key: connect one
  Instagram Business/Creator account, publish a test Reel, confirm the v2
  connect/comments paths against the live spec.
- **Nothing else for v1.** No Anthropic key of his is needed anywhere — users
  bring their own. No payments wired (pricing page is a placeholder).
- Optional later: a custom domain, a real database for job history (v1 uses
  an in-memory job store — jobs vanish on server restart), Vercel Blob/S3
  for durable MP4 downloads.
