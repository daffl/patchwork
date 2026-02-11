import type { DiscoveredView, ConfigMap } from "./types.js";
import { discoverViews } from "./discovery.js";

/** Truncate an automerge URL for display */
function truncateUrl(url: string | null): string {
  if (!url) return "";
  if (url.length <= 28) return url;
  return url.slice(0, 14) + "\u2026" + url.slice(-10);
}

const BADGE_STYLES = `
  position: fixed;
  background: rgba(20, 20, 40, 0.92);
  color: #ccc;
  font: 11px/1.4 "SF Mono", "JetBrains Mono", "Fira Code", monospace;
  padding: 3px 8px;
  border-radius: 4px;
  z-index: 10000;
  pointer-events: auto;
  white-space: nowrap;
  max-width: 500px;
  overflow: hidden;
  text-overflow: ellipsis;
  border: 1px solid rgba(120, 140, 255, 0.3);
`;

/**
 * Render label badges into the overlay, positioned at each
 * discovered patchwork-view element.
 */
export function renderLabels(
  overlay: HTMLElement,
  configMap: ConfigMap | null
): void {
  // Re-discover views to get fresh bounding rects (post-transform)
  const views = discoverViews();

  for (const v of views) {
    if (!v.toolId && !v.docUrl) continue;

    // Skip the root frame view (depth 0) — it's the container, not a slot
    if (v.depth === 0) continue;

    const badge = document.createElement("div");
    badge.style.cssText = BADGE_STYLES;

    // Position above the element
    const top = v.rect.top - 26;
    const left = v.rect.left;
    badge.style.top = `${Math.max(2, top)}px`;
    badge.style.left = `${Math.max(2, left)}px`;

    // Build label text
    const parts: string[] = [];

    if (v.toolId) {
      const span = document.createElement("span");
      span.style.color = "#8ba4ff";
      span.style.fontWeight = "600";
      span.textContent = v.toolId;
      badge.appendChild(span);
    }

    const configField = v.toolId ? configMap?.get(v.toolId) : null;
    if (configField) {
      const span = document.createElement("span");
      span.style.color = "#888";
      span.textContent = ` (${configField})`;
      badge.appendChild(span);
    }

    if (v.docUrl) {
      const sep = document.createElement("span");
      sep.style.color = "#555";
      sep.textContent = " \u00b7 ";
      badge.appendChild(sep);

      const urlSpan = document.createElement("span");
      urlSpan.style.color = "#7a9a6a";
      urlSpan.textContent = truncateUrl(v.docUrl);
      urlSpan.title = v.docUrl;
      badge.appendChild(urlSpan);
    }

    overlay.appendChild(badge);
  }
}
