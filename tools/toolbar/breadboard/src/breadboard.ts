import type { DocHandle } from "@automerge/automerge-repo";
import type { PatchworkViewElement, StyleOriginals, EnrichedConfigMap } from "./types.js";
import { discoverViews, observeViewChanges } from "./discovery.js";
import { applyPullApart, restoreAll } from "./pull-apart.js";
import { renderCards, cleanupOverlayTimer } from "./render.js";
import { tryReadAccountDoc, getAccountDocUrl } from "./enrichment.js";
import { createSlotChangeHandler } from "./editing.js";
import { clearPositionCache } from "./layout.js";

// ============================================================================
// Activate / Deactivate
// ============================================================================

function activate(toolElement: PatchworkViewElement): () => void {
  const originals: StyleOriginals = new Map();
  let labelRafId: number;
  let configMap: EnrichedConfigMap | null = null;

  // 1. Discover all patchwork-view elements
  const views = discoverViews();

  // 2. Get account doc URL for write-back
  const accountDocUrl = getAccountDocUrl(views);
  const onSlotChange = createSlotChangeHandler(toolElement, accountDocUrl);

  // 3. Apply the pull-apart CSS transforms (two-phase)
  const cleanupPullApart = applyPullApart(views, originals);

  // 4. Create the overlay container
  const overlay = document.createElement("div");
  overlay.id = "breadboard-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:9999;pointer-events:none;";
  document.body.appendChild(overlay);

  // 5. Render cards (re-usable, called after transforms settle and on changes)
  function scheduleRender() {
    cancelAnimationFrame(labelRafId);
    labelRafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        cleanupOverlayTimer(overlay);
        overlay.innerHTML = "";
        // Re-discover views for fresh data (tool-id/doc-url may have changed)
        const freshViews = discoverViews();
        renderCards(overlay, freshViews, configMap, onSlotChange);
      });
    });
  }

  // 6. Cooperative enrichment (async, optional)
  scheduleRender();
  tryReadAccountDoc(views, toolElement).then((map) => {
    configMap = map;
    scheduleRender();
  });

  // 7. Watch for attribute changes on patchwork-view elements
  const observer = observeViewChanges(scheduleRender);

  // 8. Cleanup
  return () => {
    cancelAnimationFrame(labelRafId);
    cleanupPullApart();
    cleanupOverlayTimer(overlay);
    observer.disconnect();
    overlay.remove();
    restoreAll(originals);
    clearPositionCache();
  };
}

// ============================================================================
// Tool render function
// ============================================================================

function renderBreadboard(
  handle: DocHandle<unknown>,
  element: PatchworkViewElement
): () => void {
  const btn = document.createElement("button");
  btn.textContent = "\u2394";
  btn.title = "Toggle Breadboard (Cmd+Shift+B)";
  btn.style.cssText = `
    background: none; border: 1px solid transparent; border-radius: 4px;
    cursor: pointer; font-size: 16px; padding: 2px 6px; color: inherit;
    opacity: 0.6; transition: opacity 0.15s, border-color 0.15s; line-height: 1;
  `;
  btn.addEventListener("mouseenter", () => {
    btn.style.opacity = "1";
    btn.style.borderColor = "rgba(120, 140, 255, 0.4)";
  });
  btn.addEventListener("mouseleave", () => {
    if (!active) {
      btn.style.opacity = "0.6";
      btn.style.borderColor = "transparent";
    }
  });
  element.appendChild(btn);

  let active = false;
  let cleanup: (() => void) | null = null;

  function toggle() {
    active = !active;
    if (active) {
      btn.style.opacity = "1";
      btn.style.borderColor = "rgba(120, 140, 255, 0.6)";
      cleanup = activate(element);
    } else {
      btn.style.opacity = "0.6";
      btn.style.borderColor = "transparent";
      cleanup?.();
      cleanup = null;
    }
  }

  btn.addEventListener("click", toggle);

  function onKeyDown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "b") {
      e.preventDefault();
      toggle();
    }
    if (e.key === "Escape" && active) {
      toggle();
    }
  }
  document.addEventListener("keydown", onKeyDown);

  return () => {
    document.removeEventListener("keydown", onKeyDown);
    cleanup?.();
    btn.remove();
  };
}

// ============================================================================
// Plugin registration
// ============================================================================

export const plugins = [
  {
    type: "patchwork:tool" as const,
    id: "breadboard",
    name: "Breadboard",
    icon: "CircuitBoard",
    supportedDatatypes: "*" as const,
    unlisted: true,
    forTitleBar: true,
    async load() {
      return renderBreadboard;
    },
  },
];
