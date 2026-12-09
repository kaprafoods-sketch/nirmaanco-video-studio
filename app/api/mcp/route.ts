import { NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createStudioServer } from "@/lib/mcp-tools";

export const runtime = "nodejs";

/**
 * API-key auth (optional, off unless configured).
 *
 * Set MCP_API_KEYS in env to a comma-separated list of per-customer keys
 * to require `Authorization: Bearer <key>` on every MCP request. With no
 * keys configured the endpoint is open (dev mode) — set keys in production
 * before enabling anything that publishes (see ZERNIO_API_KEY): without
 * auth, anyone who finds the URL could call schedule_instagram /
 * publish_instagram with approved=true. OAuth is the follow-up step; see
 * docs/mcp-setup.md.
 */
function checkMcpAuth(req: Request): NextResponse | null {
  const keys = (process.env.MCP_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  if (keys.length === 0) return null;
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token && keys.includes(token)) return null;
  return NextResponse.json(
    { error: "Unauthorized: pass a valid MCP API key as Authorization: Bearer <key>." },
    { status: 401 }
  );
}

/**
 * POST /api/mcp — the hosted MCP server (Streamable HTTP transport).
 *
 * Any MCP client can connect here:
 *   Claude Code: claude mcp add --transport http nirmaanco-video-studio https://nirmaanco-video-studio.vercel.app/api/mcp
 *   Muse:      see docs/mcp-setup.md for the config snippet.
 *   ChatGPT:   Plugins > Add custom MCP server, paste the URL above.
 *              Remote servers only, web only; full write tools need a
 *              Business / Enterprise / Edu plan (Pro gets read/fetch only).
 *              See docs/mcp-setup.md.
 *
 * Same tools as the stdio server (mcp/server.ts) — both are built from
 * createStudioServer() in lib/mcp-tools.ts.
 *
 * Honest limit: on Vercel serverless each request is isolated and there is
 * no Chrome, so start_render queues the job in Blob for the VM render
 * worker (picks up every few minutes) instead of rendering in-request, and
 * get_job_status reads the Blob queue. Run the app locally (`npm run dev`)
 * or use the stdio server for instant rendering over MCP.
 */
async function handle(req: Request) {
  const unauthorized = checkMcpAuth(req);
  if (unauthorized) return unauthorized;
  const server = createStudioServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: no session tracking on serverless
  });
  await server.connect(transport);
  // Do NOT close the transport/server here: handleRequest returns a
  // streaming Response whose body the transport drives. Closing it
  // immediately empties the stream (the client gets HTTP 200, no events).
  // The transport ends the stream itself once the response completes.
  return transport.handleRequest(req);
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  // Streamable HTTP also serves GET for server-initiated streams; without a
  // session id there is nothing to stream, so answer plainly.
  if (!req.headers.get("mcp-session-id")) {
    return NextResponse.json(
      {
        name: "nirmaanco-video-studio",
        transport: "streamable-http",
        endpoint: "/api/mcp",
        note: "MCP clients connect with POST. See docs/mcp-setup.md.",
      },
      { status: 200 }
    );
  }
  return handle(req);
}

export async function DELETE(req: Request) {
  return handle(req);
}
