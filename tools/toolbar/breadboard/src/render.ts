import type {
  DiscoveredView,
  EnrichedConfigMap,
  OnSlotChange,
  PlacedCard,
} from "./types.js";
import { createViewCard, clearDocUrlRegistry } from "./cards.js";
import { createSvgOverlay, drawConnections } from "./connections.js";
import {
  viewKey,
  initialPositions,
  resolveCollisions,
  applyPositions,
  restoreCachedPositions,
  savePositionsToCache,
  updateCacheEntry,
} from "./layout.js";
import { createArrayEditor } from "./editing.js";

/**
 * Render one card per patchwork-view into the overlay, with SVG connections.
 * Cards are uniform: every view gets the same treatment.
 * Config field names from cooperative enrichment are optional labels.
 */
export function renderCards(
  overlay: HTMLElement,
  views: DiscoveredView[],
  configMap: EnrichedConfigMap | null,
  onSlotChange: OnSlotChange | null
): void {
  // Clear hover highlight registry from previous render
  clearDocUrlRegistry();

  // SVG for connection lines
  const svg = createSvgOverlay();
  overlay.appendChild(svg);

  // One card per view (skip root frame at depth 0)
  const allCards: PlacedCard[] = [];

  for (const view of views) {
    if (view.depth === 0) continue;
    if (!view.toolId && !view.docUrl) continue;

    const slotInfo = view.toolId ? (configMap?.get(view.toolId) ?? null) : null;

    // Array editor only for views in array config slots
    const arrayEditor =
      slotInfo?.kind === "array" && onSlotChange
        ? createArrayEditor(slotInfo, onSlotChange)
        : null;

    const card = createViewCard(view, slotInfo, onSlotChange, arrayEditor);
    const key = viewKey(view);
    overlay.appendChild(card);

    allCards.push({ card, view, x: 0, y: 0, key });
  }

  // Layout: restore cached positions, compute for new cards only
  const uncached = restoreCachedPositions(allCards);
  if (uncached.length > 0) {
    initialPositions(uncached);
    resolveCollisions(uncached);
  }
  applyPositions(allCards);
  savePositionsToCache(allCards);

  // Draw connections immediately + delayed correction after transforms settle
  drawConnections(svg, allCards);
  let drawTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    drawConnections(svg, allCards);
    drawTimer = null;
  }, 500);

  // Redraw on card drag, update cache
  for (const c of allCards) {
    c.card.addEventListener("breadboard:moved", () => {
      c.x = c.card.offsetLeft;
      c.y = c.card.offsetTop;
      updateCacheEntry(c.key, c.x, c.y);
      drawConnections(svg, allCards);
    });
  }

  // Store timer for cleanup
  (overlay as any).__drawTimer = drawTimer;
}

/** Clean up any pending draw timer on the overlay */
export function cleanupOverlayTimer(overlay: HTMLElement): void {
  const timer = (overlay as any).__drawTimer;
  if (timer) clearTimeout(timer);
}
