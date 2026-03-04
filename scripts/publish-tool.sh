#!/usr/bin/env bash
#
# Publish a single Patchwork tool: build (if applicable), sync via darn,
# and register in the module settings doc.
#
# Usage:
#   pnpm publish-tool tools/toolbar/doc-title
#   DARN=/path/to/darn pnpm publish-tool tools/toolbar/doc-title
#
# Environment:
#   DARN          Path to darn binary (default: darn)
#   SETTINGS_URL  Module settings doc URL (default: shared tools doc)
#   SKIP_REGISTER Set to 1 to skip registration (sync only)

set -euo pipefail

DARN="${DARN:-darn}"
SETTINGS_URL="${SETTINGS_URL:-automerge:2avjv6U8Uh8EzfpvRihiiqLEY5uz}"
TOOL_PATH="${1:-.}"

cd "$TOOL_PATH"
TOOL_NAME="$(basename "$PWD")"
echo "Publishing $TOOL_NAME..."

# Init if needed
if [ ! -f .darn ]; then
  echo "  No .darn workspace found, initializing..."
  "$DARN" init --peer wss://pdx.subduction.keyhive.org
fi

# Sync files to pdx
"$DARN" sync --force

# Read the tool's automerge URL
TOOL_URL=$("$DARN" info --porcelain | grep '^root_dir_id' | cut -f2)
echo "  Synced: $TOOL_URL"

# Register in the module settings doc (idempotent)
if [ "${SKIP_REGISTER:-0}" != "1" ]; then
  echo "  Registering in $SETTINGS_URL..."
  "$DARN" doc edit "$SETTINGS_URL" --create append modules "$TOOL_URL"
  echo "  Registered."
fi

echo "  Published: $TOOL_URL"
