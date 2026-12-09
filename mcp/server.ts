// Nirmaanco Video Studio — MCP server (stdio transport, local use).
//
// Run:  npm run mcp:stdio
// Connect from Claude Code:
//   claude mcp add nirmaanco-video-studio -- npx tsx /path/to/mcp/server.ts
// (or `npm run mcp:stdio` from the repo root — see docs/mcp-setup.md)
//
// Same tools as the hosted HTTP server (app/api/mcp/route.ts) — both are
// built from createStudioServer() in lib/mcp-tools.ts, so they never drift.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createStudioServer } from "../lib/mcp-tools";

async function main() {
  const server = createStudioServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Log to stderr only — stdout is the JSON-RPC channel.
  console.error("[nirmaanco-video-studio] MCP server running on stdio.");
}

main().catch((e: unknown) => {
  console.error("[nirmaanco-video-studio] MCP server failed to start:", e);
  process.exit(1);
});
