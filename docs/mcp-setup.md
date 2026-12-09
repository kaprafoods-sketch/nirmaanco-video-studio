# Connect Nirmaanco Video Studio with MCP

The studio exposes its own MCP server — the same tools as the web UI
(list niches, suggest questions, generate a 5-beat script with hook rating,
list themes, start a render, check job status, get the download link,
schedule to Instagram, list scheduled posts). Two transports, one tool list.

## Option A — Hosted (no install)

Server URL: `https://nirmaanco-video-studio.vercel.app/api/mcp`
(Streamable HTTP transport.)

**Claude Code**

```bash
claude mcp add --transport http nirmaanco-video-studio https://nirmaanco-video-studio.vercel.app/api/mcp
```

**Muse** — add to your MCP config:

```json
{
  "mcpServers": {
    "nirmaanco-video-studio": {
      "url": "https://nirmaanco-video-studio.vercel.app/api/mcp",
      "transport": "http"
    }
  }
}
```

**ChatGPT — works, with plan limits.** ChatGPT connects to remote MCP
servers from **Plugins > + > Add custom MCP server**: paste the server URL
above, pick OAuth or no authentication, and create it as a plugin. Rules
that matter (OpenAI's help pages, checked November 2026):

- Remote servers only, **web only** — no MCP in the mobile apps, and
  ChatGPT cannot start a local stdio server.
- **Full MCP (read + write tools)** is only for **Business, Enterprise
  and Edu** plans. **Pro** can connect custom servers with **read/fetch
  permissions only** — so a Pro user can list niches, suggest questions
  and generate scripts, but cannot start renders or publish/schedule.
  Free, Go and Plus have no custom MCP server path.
- Write actions ask for confirmation each time in ChatGPT.

If your plan cannot use MCP, the supported path is the web UI
(paste-your-own-script) or Claude Code / Muse instead. We do not fake a
ChatGPT connection with unofficial wrappers or browser automation.

## Option B — Local (stdio, for instant rendering)

The hosted server has no Chrome, so `start_render` there queues the job
for the VM render worker (picks up every few minutes — expect 5–8 minutes
total). For instant rendering over MCP, run the server locally:

```bash
git clone https://github.com/kaprafoods-sketch/nirmaanco-video-studio
cd nirmaanco-video-studio
npm install
npm run mcp:stdio
```

**Claude Code (local stdio)**

```bash
claude mcp add nirmaanco-video-studio -- npx tsx /absolute/path/to/nirmaanco-video-studio/mcp/server.ts
```

**Muse (local stdio)**

```json
{
  "mcpServers": {
    "nirmaanco-video-studio": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/nirmaanco-video-studio/mcp/server.ts"]
    }
  }
}
```

## Tools

| Tool | What it does |
|---|---|
| `list_niches` | Niches a short can be about. |
| `suggest_questions` | 3 video questions for a niche (offset rotates). |
| `generate_script` | 5-beat script + hook rating (score 0–4). Needs the user's own Anthropic key (`apiKey` arg) — BYOAI, never stored. |
| `list_themes` | The 6 cartoon themes. |
| `start_render` | Render 1080×1920 MP4. Returns a jobId; poll `get_job_status`. |
| `preview_frames` | Render the 2–3 review frames (JPEGs) for a script + theme, before the full render. Fails fast where the server cannot render. |
| `get_job_status` | Job status + progress. |
| `get_download_url` | MP4 link when the job is ready. |
| `publish_instagram` | Publish the Reel NOW via Zernio. Requires `approved: true` — only after the user reviewed the video and said to publish it. |
| `schedule_instagram` | Schedule the Reel via Zernio. Requires `approved: true` — only after the user reviewed the video and said to schedule it. |
| `list_scheduled_posts` | Scheduled posts + status. |

## Auth — API keys (OAuth is the follow-up)

The hosted server accepts an optional API key per customer:

- Set `MCP_API_KEYS` in env to a comma-separated list of keys (one per
  customer, e.g. `MCP_API_KEYS=key-aaa,key-bbb`). Every MCP request must
  then send `Authorization: Bearer <key>`. A wrong or missing key gets
  HTTP 401.
- With no keys configured the endpoint is open (dev mode). **Set keys in
  production before enabling Instagram publishing** — without auth, anyone
  who finds the URL could call `publish_instagram` / `schedule_instagram`
  with `approved=true` and post using the server's Zernio key.
- On Vercel: Project → Settings → Environment Variables → add
  `MCP_API_KEYS`, then redeploy. Never put keys in the repo.
- Claude Code passes the header with `--header "Authorization: Bearer
  <key>"` on `claude mcp add --transport http`. For ChatGPT, pick OAuth
  or no authentication when adding the server; API-key headers are not
  supported there, so key auth applies to Claude Code / Muse clients.
- OAuth (proper per-user login) is the follow-up step — not shipped yet.

## Keys and approval

- **Anthropic key (BYOAI):** `generate_script` takes the user's own key per
  call. It is never stored server-side. Without a key the tool fails with a
  clear message — paste a script from ChatGPT/Claude/Muse chat instead.
- **Instagram scheduling:** `schedule_instagram` refuses unless
  `approved: true`. Nothing publishes or schedules without the user having
  reviewed that video and approved it.
- **Zernio key:** server-side only (`ZERNIO_API_KEY` env var). MCP clients
  never see it. Instagram publishing is not configured until the owner sets
  that key — see README §Instagram.
