import type {
  DiscoveredView,
  EnrichedConfigMap,
  Region,
  SlotInfo,
} from "./types.js";
import { discoverViews } from "./discovery.js";

// ============================================================================
// Helpers
// ============================================================================

function truncateUrl(url: string | null): string {
  if (!url) return "";
  if (url.length <= 28) return url;
  return url.slice(0, 14) + "\u2026" + url.slice(-10);
}

/** Determine the region for a view based on its enriched config data */
function getRegion(
  v: DiscoveredView,
  configMap: EnrichedConfigMap | null
): Region {
  if (!configMap || !v.toolId) return "bottom";
  const info = configMap.get(v.toolId);
  return info?.region ?? "bottom";
}

/** Get the center point of a DOMRect */
function rectCenter(r: DOMRect): { x: number; y: number } {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Get the midpoint of a rect edge closest to a given region */
function rectEdge(r: DOMRect, region: Region): { x: number; y: number } {
  switch (region) {
    case "left":
      return { x: r.left, y: r.top + r.height / 2 };
    case "right":
      return { x: r.right, y: r.top + r.height / 2 };
    case "top":
      return { x: r.left + r.width / 2, y: r.top };
    case "bottom":
      return { x: r.left + r.width / 2, y: r.bottom };
  }
}

// ============================================================================
// SVG creation
// ============================================================================

function createSvgOverlay(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;z-index:9998;pointer-events:none;";
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  return svg;
}

function drawLine(
  svg: SVGSVGElement,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): void {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  line.setAttribute("stroke", "rgba(120, 140, 255, 0.4)");
  line.setAttribute("stroke-width", "1.5");
  line.setAttribute("stroke-dasharray", "4 3");
  svg.appendChild(line);
}

// ============================================================================
// Label card styles
// ============================================================================

const CARD_BASE = `
  position: fixed;
  background: rgba(18, 18, 30, 0.94);
  color: #ccc;
  font: 11px/1.5 "SF Mono", "JetBrains Mono", "Fira Code", monospace;
  padding: 6px 10px;
  border-radius: 6px;
  z-index: 10000;
  pointer-events: auto;
  border: 1px solid rgba(120, 140, 255, 0.25);
  max-width: 280px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.3);
`;

// ============================================================================
// Label card content
// ============================================================================

function createLabelCard(
  v: DiscoveredView,
  slotInfo: SlotInfo | null,
  editContainer: HTMLElement | null
): HTMLElement {
  const card = document.createElement("div");
  card.style.cssText = CARD_BASE;

  // Config field name
  if (slotInfo) {
    const fieldEl = document.createElement("div");
    fieldEl.style.cssText = "color: #888; font-size: 10px; margin-bottom: 2px;";
    fieldEl.textContent = slotInfo.fieldName;
    if (slotInfo.kind === "array") {
      fieldEl.textContent += " []";
    }
    card.appendChild(fieldEl);
  }

  // Tool ID
  if (v.toolId) {
    const toolEl = document.createElement("div");
    toolEl.style.cssText =
      "color: #8ba4ff; font-weight: 600; margin-bottom: 2px;";
    toolEl.textContent = v.toolId;
    card.appendChild(toolEl);
  }

  // Doc URL
  if (v.docUrl) {
    const urlEl = document.createElement("div");
    urlEl.style.cssText = "color: #7a9a6a; font-size: 10px;";
    urlEl.textContent = truncateUrl(v.docUrl);
    urlEl.title = v.docUrl;
    card.appendChild(urlEl);
  }

  // Edit controls container (if provided)
  if (editContainer) {
    card.appendChild(editContainer);
  }

  return card;
}

// ============================================================================
// Label positioning
// ============================================================================

interface PositionedLabel {
  view: DiscoveredView;
  region: Region;
  card: HTMLElement;
}

/**
 * Position label cards in the viewport margins created by the zoom-out.
 * Groups labels by region and spaces them evenly.
 */
function positionCards(labels: PositionedLabel[]): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;

  // Group by region
  const groups: Record<Region, PositionedLabel[]> = {
    left: [],
    right: [],
    top: [],
    bottom: [],
  };
  for (const l of labels) {
    groups[l.region].push(l);
  }

  // Left region: stack vertically, aligned to left edge
  for (let i = 0; i < groups.left.length; i++) {
    const l = groups.left[i];
    const edge = rectEdge(l.view.rect, "left");
    l.card.style.left = `${margin}px`;
    l.card.style.top = `${Math.max(margin, edge.y - 20)}px`;
  }

  // Right region: stack vertically, aligned to right edge
  for (let i = 0; i < groups.right.length; i++) {
    const l = groups.right[i];
    const edge = rectEdge(l.view.rect, "right");
    l.card.style.right = `${margin}px`;
    l.card.style.top = `${Math.max(margin, edge.y - 20 + i * 8)}px`;
  }

  // Top region: space horizontally across the top
  const topCount = groups.top.length;
  if (topCount > 0) {
    // Distribute labels evenly across the top, centered on their element
    for (let i = 0; i < topCount; i++) {
      const l = groups.top[i];
      const center = rectCenter(l.view.rect);
      l.card.style.left = `${Math.max(margin, center.x - 60)}px`;
      l.card.style.top = `${margin}px`;
    }
  }

  // Bottom region: center below the frame
  for (let i = 0; i < groups.bottom.length; i++) {
    const l = groups.bottom[i];
    const center = rectCenter(l.view.rect);
    l.card.style.left = `${Math.max(margin, center.x - 60)}px`;
    l.card.style.bottom = `${margin}px`;
  }
}

// ============================================================================
// Main render
// ============================================================================

/**
 * Render label cards and SVG connection lines into the overlay.
 *
 * @param overlay - The overlay container element
 * @param configMap - Enriched config data (may be null if cooperative layer failed)
 * @param createEditControls - Optional function to create edit controls for a slot
 */
export function renderLabels(
  overlay: HTMLElement,
  configMap: EnrichedConfigMap | null,
  createEditControls?: (slotInfo: SlotInfo) => HTMLElement | null
): void {
  const views = discoverViews();

  // Create SVG for connection lines
  const svg = createSvgOverlay();
  overlay.appendChild(svg);

  // Build label cards for each visible patchwork-view (skip root)
  const labels: PositionedLabel[] = [];

  for (const v of views) {
    if (!v.toolId && !v.docUrl) continue;
    if (v.depth === 0) continue;

    const region = getRegion(v, configMap);
    const slotInfo = v.toolId ? (configMap?.get(v.toolId) ?? null) : null;

    // Create edit controls if available
    const editEl =
      slotInfo && createEditControls ? createEditControls(slotInfo) : null;

    const card = createLabelCard(v, slotInfo, editEl);
    overlay.appendChild(card);
    labels.push({ view: v, region, card });
  }

  // Position all cards in the margins
  positionCards(labels);

  // Draw connection lines (after cards are positioned, use rAF to get final rects)
  requestAnimationFrame(() => {
    for (const l of labels) {
      const cardRect = l.card.getBoundingClientRect();
      const elemEdge = rectEdge(l.view.rect, l.region);

      // Connect from the card edge closest to the element
      let cardX: number, cardY: number;
      switch (l.region) {
        case "left":
          cardX = cardRect.right;
          cardY = cardRect.top + cardRect.height / 2;
          break;
        case "right":
          cardX = cardRect.left;
          cardY = cardRect.top + cardRect.height / 2;
          break;
        case "top":
          cardX = cardRect.left + cardRect.width / 2;
          cardY = cardRect.bottom;
          break;
        case "bottom":
          cardX = cardRect.left + cardRect.width / 2;
          cardY = cardRect.top;
          break;
      }

      drawLine(svg, cardX, cardY, elemEdge.x, elemEdge.y);
    }
  });
}
