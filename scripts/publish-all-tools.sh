#!/usr/bin/env bash
#
# Publish all Patchwork tools: sync each tool's built artifacts via darn
# and register them in the module settings doc.
#
# Usage:
#   pnpm publish-all-tools
#   DARN=/path/to/darn pnpm publish-all-tools
#   SKIP_REGISTER=1 pnpm publish-all-tools  # sync only, no registration

set -euo pipefail

DARN="${DARN:-darn}"
SETTINGS_URL="${SETTINGS_URL:-automerge:2avjv6U8Uh8EzfpvRihiiqLEY5uz}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TOOLS_DIR="$(dirname "$SCRIPT_DIR")/tools"

# Clear the modules list first so stale tool URLs are removed.
# Each publish-tool.sh invocation will append its URL back.
echo "=== Clearing modules list in $SETTINGS_URL ==="
"$DARN" doc edit "$SETTINGS_URL" clear modules || true
echo

URLS=()

for dir in \
  account-picker \
  contact \
  codemirror/codemirror-embed \
  codemirror/codemirror-markdown \
  editors/orionmark \
  editors/tldraw4 \
  sidebars/comments-view \
  sidebars/context-sidebar \
  sidebars/context-view \
  sidebars/history-view \
  sidebars/sideboard \
  tiny-patchwork/commands \
  tiny-patchwork/frame-configurator \
  tiny-patchwork/module-settings-manager \
  tiny-patchwork/patchwork-frame \
  toolbar/add-doc-to-sidebar-button \
  toolbar/back-link-button \
  toolbar/doc-title \
  toolbar/sidebar-toggles \
  toolbar/spacer \
  toolbar/sync-indicator
do
  echo "=== $dir ==="
  bash "$SCRIPT_DIR/publish-tool.sh" "$TOOLS_DIR/$dir"
  echo
done
