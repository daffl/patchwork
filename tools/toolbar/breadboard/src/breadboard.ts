import type { DocHandle } from "@automerge/automerge-repo";
import type { PatchworkViewElement, StyleOriginals } from "./types.js";
import { discoverViews, observeViewChanges } from "./discovery.js";
import { applyPullApart, restoreAll } from "./pull-apart.js";
import { renderLabels } from "./labels.js";
import { tryReadAccountDoc } from "./enrichment.js";

// ============================================================================
// Activate / Deactivate
// ============================================================================

function activate(toolElement: PatchworkViewElement): () => void {
  const originals: StyleOriginals = new Map();
  let labelRafId: number;
  let configMap: Map<string, string> | null = null;

  // 1. Discover all patchwork-view elements
  const views = discoverViews();

  // 2. Apply the pull-apart CSS transforms
  applyPullApart(views, originals);

  // 3. Create the overlay container
  const overlay = document.createElement("div");
  overlay.id = "breadboard-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:9999;pointer-events:none;";
  document.body.appendChild(overlay);

  // 4. Label rendering (re-usable, called after transforms settle and on changes)
  function scheduleLabels() {
    cancelAnimationFrame(labelRafId);
    labelRafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        overlay.innerHTML = "";
        renderLabels(overlay, configMap);
      });
    });
  }

  // 5. Cooperative enrichment (async, optional — labels render immediately,
  //    then re-render with config field names once the account doc is read)
  scheduleLabels();
  tryReadAccountDoc(views, toolElement).then((map) => {
    configMap = map;
    scheduleLabels();
  });

  // 6. Watch for attribute changes on patchwork-view elements
  const observer = observeViewChanges(scheduleLabels);

  // 7. Return cleanup function
  return () => {
    cancelAnimationFrame(labelRafId);
    observer.disconnect();
    overlay.remove();
    restoreAll(originals);
  };
}

// ============================================================================
// Tool render function
// ============================================================================

function renderBreadboard(
  handle: DocHandle<unknown>,
  element: PatchworkViewElement
): () => void {
  // Render a small toggle button
  const btn = document.createElement("button");
  btn.textContent = "\u2394"; // Unicode "software function" symbol
  btn.title = "Toggle Breadboard (Cmd+Shift+B)";
  btn.style.cssText = `
    background: none;
    border: 1px solid transparent;
    border-radius: 4px;
    cursor: pointer;
    font-size: 16px;
    padding: 2px 6px;
    color: inherit;
    opacity: 0.6;
    transition: opacity 0.15s, border-color 0.15s;
    line-height: 1;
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

  // Global keyboard shortcut
  function onKeyDown(e: KeyboardEvent) {
    console.log("onKeyDown", e.key);
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "b") {
      e.preventDefault();
      toggle();
    }
    if (e.key === "Escape" && active) {
      toggle();
    }
  }
  document.addEventListener("keydown", onKeyDown);

  // Cleanup when the tool is torn down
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
