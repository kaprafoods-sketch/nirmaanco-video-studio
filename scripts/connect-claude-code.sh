#!/usr/bin/env bash
# Nirmaanco Video Studio — one-command MCP connect for Claude Code (macOS / Linux)
#
# Run this one line in Terminal:
#   curl -fsSL https://raw.githubusercontent.com/kaprafoods-sketch/nirmaanco-video-studio/master/scripts/connect-claude-code.sh | bash
#
# The script asks for your MCP API key (typed hidden) and runs:
#   claude mcp add --transport http nirmaanco-video-studio \
#     https://nirmaanco-video-studio.vercel.app/api/mcp \
#     --header "Authorization: Bearer <your-key>"
#
# You can also pass the key as an argument — but it will then sit in your
# shell history, so the prompt is the safer default:
#   curl -fsSL .../connect-claude-code.sh | bash -s -- "YOUR-KEY"
#
# The key is never stored in this script or in the repo. It goes straight
# to `claude mcp add`, which keeps it in your local Claude Code config.
set -euo pipefail

MCP_URL="https://nirmaanco-video-studio.vercel.app/api/mcp"
SERVER_NAME="nirmaanco-video-studio"

KEY="${1:-}"
if [ -z "$KEY" ]; then
  printf 'Paste your Nirmaanco Video Studio MCP key (hidden as you type): '
  # stdin is the piped script itself when run via `curl | bash`, so read
  # the key from the terminal instead.
  if [ -e /dev/tty ]; then read -rs KEY < /dev/tty; else read -rs KEY; fi
  printf '\n'
fi
if [ -z "$KEY" ]; then
  echo "No key given — nothing was changed."
  exit 1
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "Claude Code CLI not found. Install it first (https://code.claude.com/docs/en/setup), then run this again."
  exit 1
fi

claude mcp add --transport http "$SERVER_NAME" "$MCP_URL" --header "Authorization: Bearer $KEY"

echo
echo "Verifying:"
claude mcp list | grep -i "$SERVER_NAME" || true
echo
echo "Done. Test it: ask Claude 'List the tools on $SERVER_NAME and suggest three questions for the Science niche.'"
