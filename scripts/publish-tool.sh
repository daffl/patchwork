#!/usr/bin/env bash
#
# Publish a single Patchwork tool: upload via darn, then register in module settings.
#
# Usage:
#   pnpm publish-tool tools/toolbar/doc-title
#   DARN=/path/to/darn pnpm publish-tool tools/toolbar/doc-title
#   SETTINGS_URL=automerge:xxx pnpm publish-tool tools/toolbar/doc-title

set -euo pipefail

DARN="${DARN:-darn}"
SETTINGS_URL="${SETTINGS_URL:-automerge:2u4x5b6JdSMDkyyMrQRzb8dreHhL}"
TOOL_PATH="${1:-.}"

cd "$TOOL_PATH"
echo "Publishing $(basename "$PWD")..."

# Init if needed
if [ ! -f .darn ]; then
  echo "No .darn workspace found, initializing..."
  "$DARN" init --peer wss://pdx.subduction.keyhive.org
fi

# Upload files to pdx
"$DARN" sync --force

# Get the tool's automerge URL
TOOL_URL=$("$DARN" info --porcelain | grep '^root_dir_id' | cut -f2)

if [ -z "$TOOL_URL" ]; then
  echo "Error: could not read tool URL from darn info" >&2
  exit 1
fi

# Register in module settings
pnpm --filter @inkandswitch/patchwork-modules exec -- \
  patchwork-modules add "$SETTINGS_URL" "$TOOL_URL"

echo "Published $TOOL_URL"
