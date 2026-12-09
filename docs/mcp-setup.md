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

**ChatGPT — limited, read this first.** ChatGPT does not connect to
arbitrary remote MCP servers the way Claude Code and Muse do. MCP works in
ChatGPT **developer mode / ChatGPT apps** only (a developer builds a ChatGPT
app around the server). There is no paste-a-URL-and-go path in ChatGPT
today, and we do not fake one with unofficial wrappers or browser
automation. If you use ChatGPT, the supported path is the web UI
(paste-your-own-script) or a ChatGPT app built on this server.

## Option B — Local (stdio, for real rendering)

The hosted server cannot render video (Vercel serverless: no Chrome, 10s
function limit — `start_render` fails fast there with the local command).
For rendering over MCP, run the server locally:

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
| `get_job_status` | Job status + progress. |
| `get_download_url` | MP4 link when the job is ready. |
| `schedule_instagram` | Schedule the Reel via Zernio. Requires `approved: true` — only after the user reviewed the video and said to schedule it. |
| `list_scheduled_posts` | Scheduled posts + status. |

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
