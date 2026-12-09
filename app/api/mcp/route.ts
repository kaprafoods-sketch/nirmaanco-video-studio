import { NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createStudioServer } from "@/lib/mcp-tools";

export const runtime = "nodejs";

/**
 * POST /api/mcp — the hosted MCP server (Streamable HTTP transport).
 *
 * Any MCP client can connect here:
 *   Claude Code: claude mcp add --transport http nirmaanco-video-studio https://nirmaanco-video-studio.vercel.app/api/mcp
 *   Muse:      see docs/mcp-setup.md for the config snippet.
 *   ChatGPT:   limited — MCP works in ChatGPT developer mode / ChatGPT apps
 *              only. See docs/mcp-setup.md; we do not claim universal support.
 *
 * Same tools as the stdio server (mcp/server.ts) — both are built from
 * createStudioServer() in lib/mcp-tools.ts.
 *
 * Honest limit: on Vercel serverless each request is isolated, so the
 * render tools behave like the web UI there — start_render fails fast with
 * the local command (no Chrome, 10s limit), and jobs are not shared between
 * requests. Run the app locally (`npm run dev`) or use the stdio server
 * for real rendering over MCP.
 */
async function handle(req: Request) {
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
