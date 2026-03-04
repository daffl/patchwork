#!/usr/bin/env bash
#
# Publish all Patchwork tools: upload via darn, then register in module settings.
#
# Usage:
#   pnpm publish-all-tools
#   DARN=/path/to/darn pnpm publish-all-tools

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TOOLS_DIR="$(dirname "$SCRIPT_DIR")/tools"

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
  toolbar/sync-indicator \
  toolbar/tool-picker
do
  echo "=== $dir ==="
  bash "$SCRIPT_DIR/publish-tool.sh" "$TOOLS_DIR/$dir"
done
