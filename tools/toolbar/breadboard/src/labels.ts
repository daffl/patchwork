import type {
  DiscoveredView,
  EnrichedConfigMap,
  OnSlotChange,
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

/**
 * Get the midpoint of a rect edge closest to a given region.
 * A small outward nudge (2px) so the line lands on the outline border
 * rather than overlapping the content edge.
 */
function rectEdge(r: DOMRect, region: Region): { x: number; y: number } {
  const nudge = 2;
  switch (region) {
    case "left":
      return { x: r.left - nudge, y: r.top + r.height / 2 };
    case "right":
      return { x: r.right + nudge, y: r.top + r.height / 2 };
    case "top":
      return { x: r.left + r.width / 2, y: r.top - nudge };
    case "bottom":
      return { x: r.left + r.width / 2, y: r.bottom + nudge };
  }
}

// ============================================================================
// Slot grouping: one label per config field, not per view
// ============================================================================

interface SlotGroup {
  fieldName: string;
  slotInfo: SlotInfo;
  region: Region;
  views: DiscoveredView[]; // all views that belong to this slot
}

interface UngroupedView {
  view: DiscoveredView;
}

/**
 * Group discovered views by their config slot.
 * Array slots (e.g. documentToolbarToolIds) get ONE group with all their views.
 * Single slots get one group per slot.
 * Views with no slot match become ungrouped.
 */
function groupBySlot(
  views: DiscoveredView[],
  configMap: EnrichedConfigMap | null
): { groups: SlotGroup[]; ungrouped: UngroupedView[] } {
  const groups = new Map<string, SlotGroup>();
  const ungrouped: UngroupedView[] = [];

  for (const v of views) {
    if (v.depth === 0) continue; // skip root frame
    if (!v.toolId && !v.docUrl) continue;

    const info = v.toolId ? configMap?.get(v.toolId) ?? null : null;

    if (info) {
      let group = groups.get(info.fieldName);
      if (!group) {
        group = {
          fieldName: info.fieldName,
          slotInfo: info,
          region: info.region,
          views: [],
        };
        groups.set(info.fieldName, group);
      }
      group.views.push(v);
    } else {
      ungrouped.push({ view: v });
    }
  }

  return { groups: Array.from(groups.values()), ungrouped };
}

// ============================================================================
// SVG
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
  x1: number, y1: number,
  x2: number, y2: number
): void {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  line.setAttribute("stroke", "rgba(120, 140, 255, 0.4)");
  line.setAttribute("stroke-width", "1.5");
  svg.appendChild(line);
}

// ============================================================================
// Label card styles
// ============================================================================

const CARD_BASE = `
  position: absolute;
  background: rgba(18, 18, 30, 0.94);
  color: #ccc;
  font: 11px/1.5 "SF Mono", "JetBrains Mono", "Fira Code", monospace;
  padding: 6px 10px;
  border-radius: 6px;
  z-index: 10000;
  pointer-events: auto;
  border: 1px solid rgba(120, 140, 255, 0.25);
  max-width: 260px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.3);
  cursor: grab;
  user-select: none;
`;

// ============================================================================
// Editable URL input
// ============================================================================

const INPUT_STYLE = `
  background: rgba(40, 40, 60, 0.9); color: #ccc;
  border: 1px solid rgba(120, 140, 255, 0.15); border-radius: 3px;
  font: 10px/1.4 "SF Mono", monospace; padding: 2px 4px; width: 100%;
  outline: none; box-sizing: border-box;
`;

function createEditableField(
  label: string,
  value: string,
  color: string,
  onCommit: (newValue: string) => void
): HTMLElement {
  const row = document.createElement("div");
  row.style.cssText = "margin-bottom: 3px;";

  const labelEl = document.createElement("div");
  labelEl.style.cssText = `color: #666; font-size: 9px; margin-bottom: 1px;`;
  labelEl.textContent = label;
  row.appendChild(labelEl);

  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.style.cssText = INPUT_STYLE;
  input.style.color = color;

  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // don't trigger breadboard shortcuts
    if (e.key === "Enter") {
      input.blur();
    }
  });
  input.addEventListener("blur", () => {
    if (input.value !== value) {
      onCommit(input.value);
    }
  });

  row.appendChild(input);
  return row;
}

// ============================================================================
// Label card creation
// ============================================================================

/** Create a label card for a slot group (one card per config field) */
function createSlotCard(
  group: SlotGroup,
  editContainer: HTMLElement | null,
  onConfigChange?: (fieldName: string, newValue: string | string[]) => void
): HTMLElement {
  const card = document.createElement("div");
  card.style.cssText = CARD_BASE;

  // Field name header
  const fieldEl = document.createElement("div");
  fieldEl.style.cssText = "color: #888; font-size: 10px; margin-bottom: 3px;";
  fieldEl.textContent = group.fieldName;
  if (group.slotInfo.kind === "array") {
    fieldEl.textContent += " []";
  }
  card.appendChild(fieldEl);

  // For single slots: show tool ID and doc URL
  if (group.slotInfo.kind === "single" && group.views.length > 0) {
    const v = group.views[0];

    // Editable tool-id — sets DOM attribute AND writes to config doc
    card.appendChild(createEditableField("tool-id", v.toolId ?? "", "#8ba4ff", (val) => {
      v.element.setAttribute("tool-id", val);
      if (onConfigChange) {
        onConfigChange(group.fieldName, val);
      }
    }));

    // Editable doc-url
    card.appendChild(createEditableField("doc-url", v.docUrl ?? "", "#7a9a6a", (val) => {
      v.element.setAttribute("doc-url", val);
    }));
  }

  // For array slots: show count + per-view doc URLs
  if (group.slotInfo.kind === "array") {
    const ids = group.slotInfo.currentValue as string[];
    const countEl = document.createElement("div");
    countEl.style.cssText = "color: #8ba4ff; font-size: 10px; margin-bottom: 2px;";
    countEl.textContent = `${ids.length} tool${ids.length !== 1 ? "s" : ""}`;
    card.appendChild(countEl);

    // Show unique doc URLs across views in this slot
    const docUrls = new Set(group.views.map((v) => v.docUrl).filter(Boolean));
    for (const url of docUrls) {
      const urlEl = document.createElement("div");
      urlEl.style.cssText = "color: #7a9a6a; font-size: 9px; overflow: hidden; text-overflow: ellipsis;";
      urlEl.textContent = truncateUrl(url);
      urlEl.title = url ?? "";
      card.appendChild(urlEl);
    }
  }

  // Slot edit controls (add/remove from config)
  if (editContainer) {
    card.appendChild(editContainer);
  }

  makeDraggable(card);
  return card;
}

/** Create a label card for a view not in any config slot */
function createUngroupedCard(v: DiscoveredView): HTMLElement {
  const card = document.createElement("div");
  card.style.cssText = CARD_BASE;

  // Editable tool-id
  card.appendChild(createEditableField("tool-id", v.toolId ?? "", "#8ba4ff", (val) => {
    v.element.setAttribute("tool-id", val);
  }));

  // Editable doc-url
  card.appendChild(createEditableField("doc-url", v.docUrl ?? "", "#7a9a6a", (val) => {
    v.element.setAttribute("doc-url", val);
  }));

  makeDraggable(card);
  return card;
}

// ============================================================================
// Draggable cards
// ============================================================================

function makeDraggable(card: HTMLElement): void {
  let startX = 0, startY = 0, startLeft = 0, startTop = 0;

  card.addEventListener("mousedown", (e: MouseEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "SELECT" || tag === "BUTTON" || tag === "OPTION" || tag === "INPUT") return;

    e.preventDefault();
    e.stopPropagation();
    startX = e.clientX;
    startY = e.clientY;
    startLeft = card.offsetLeft;
    startTop = card.offsetTop;
    card.style.cursor = "grabbing";

    const onMove = (ev: MouseEvent) => {
      card.style.left = `${startLeft + ev.clientX - startX}px`;
      card.style.top = `${startTop + ev.clientY - startY}px`;
      // Mark that we need to redraw lines
      card.dispatchEvent(new CustomEvent("breadboard:moved"));
    };
    const onUp = () => {
      card.style.cursor = "grab";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });
}

// ============================================================================
// Positioning: initial layout + simple collision resolution
// ============================================================================

interface PlacedCard {
  card: HTMLElement;
  region: Region;
  targetViews: DiscoveredView[];
  x: number;
  y: number;
  key: string;
}

function initialPositions(cards: PlacedCard[]): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 10;

  const groups: Record<Region, PlacedCard[]> = {
    left: [], right: [], top: [], bottom: [],
  };
  for (const c of cards) groups[c.region].push(c);

  // Left: stack vertically on left edge
  for (let i = 0; i < groups.left.length; i++) {
    const c = groups.left[i];
    // Align vertically with average of target views
    const avgY = c.targetViews.reduce((s, v) => s + v.rect.top + v.rect.height / 2, 0)
      / (c.targetViews.length || 1);
    c.x = pad;
    c.y = Math.max(pad, avgY - 40);
  }

  // Right: stack vertically on right edge
  for (let i = 0; i < groups.right.length; i++) {
    const c = groups.right[i];
    const avgY = c.targetViews.reduce((s, v) => s + v.rect.top + v.rect.height / 2, 0)
      / (c.targetViews.length || 1);
    c.x = vw - 270;
    c.y = Math.max(pad, avgY - 40 + i * 10); // slight stagger
  }

  // Top: spread horizontally
  const topCards = groups.top;
  if (topCards.length > 0) {
    const spacing = Math.min(280, (vw - 2 * pad) / topCards.length);
    const startX = Math.max(pad, (vw - spacing * topCards.length) / 2);
    for (let i = 0; i < topCards.length; i++) {
      topCards[i].x = startX + i * spacing;
      topCards[i].y = pad;
    }
  }

  // Bottom: center
  for (let i = 0; i < groups.bottom.length; i++) {
    const c = groups.bottom[i];
    const avgX = c.targetViews.reduce((s, v) => s + v.rect.left + v.rect.width / 2, 0)
      / (c.targetViews.length || 1);
    c.x = Math.max(pad, avgX - 120);
    c.y = vh - 120;
  }
}

/** Simple collision resolution: push overlapping cards apart */
function resolveCollisions(cards: PlacedCard[], iterations: number = 8): void {
  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length; j++) {
        const a = cards[i];
        const b = cards[j];
        // Approximate card size
        const w = 260, h = 80;
        const overlapX = (w) - Math.abs(a.x - b.x);
        const overlapY = (h) - Math.abs(a.y - b.y);

        if (overlapX > 0 && overlapY > 0) {
          // Push apart along the axis with less overlap
          if (overlapX < overlapY) {
            const push = overlapX / 2 + 4;
            if (a.x < b.x) { a.x -= push; b.x += push; }
            else { a.x += push; b.x -= push; }
          } else {
            const push = overlapY / 2 + 4;
            if (a.y < b.y) { a.y -= push; b.y += push; }
            else { a.y += push; b.y -= push; }
          }
        }
      }
    }

    // Clamp to viewport
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const c of cards) {
      c.x = Math.max(4, Math.min(vw - 200, c.x));
      c.y = Math.max(4, Math.min(vh - 60, c.y));
    }
  }
}

function applyPositions(cards: PlacedCard[]): void {
  for (const c of cards) {
    c.card.style.left = `${c.x}px`;
    c.card.style.top = `${c.y}px`;
  }
}

// ============================================================================
// Connection lines
// ============================================================================

function drawConnections(
  svg: SVGSVGElement,
  cards: PlacedCard[]
): void {
  // Clear existing lines
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  for (const c of cards) {
    const cardRect = c.card.getBoundingClientRect();
    const cardCx = cardRect.left + cardRect.width / 2;
    const cardCy = cardRect.top + cardRect.height / 2;

    // Get the card edge point facing the target region
    let cardEdgeX: number, cardEdgeY: number;
    switch (c.region) {
      case "left":
        cardEdgeX = cardRect.right;
        cardEdgeY = cardCy;
        break;
      case "right":
        cardEdgeX = cardRect.left;
        cardEdgeY = cardCy;
        break;
      case "top":
        cardEdgeX = cardCx;
        cardEdgeY = cardRect.bottom;
        break;
      case "bottom":
        cardEdgeX = cardCx;
        cardEdgeY = cardRect.top;
        break;
    }

    for (const v of c.targetViews) {
      // Get FRESH bounding rect — the stored v.rect is stale after CSS transforms
      const freshRect = v.element.getBoundingClientRect();
      const elemEdge = rectEdge(freshRect, c.region);
      drawLine(svg, cardEdgeX, cardEdgeY, elemEdge.x, elemEdge.y);
    }
  }
}

// ============================================================================
// Main render
// ============================================================================

// ============================================================================
// Position cache: persists card positions across re-renders
// ============================================================================

const positionCache = new Map<string, { x: number; y: number }>();

/** Stable key for a card: fieldName for slots, toolId for ungrouped */
function cardKey(group: SlotGroup | null, view: DiscoveredView | null): string {
  if (group) return `slot:${group.fieldName}`;
  if (view?.toolId) return `view:${view.toolId}`;
  if (view?.docUrl) return `view:${view.docUrl}`;
  return `view:unknown:${Math.random()}`;
}

// ============================================================================
// Main render
// ============================================================================

/**
 * Render label cards and SVG connection lines.
 *
 * Labels are grouped by SLOT (config field), not duplicated per view.
 * Array slots like documentToolbarToolIds get ONE card with all their tools.
 * Card positions are cached so they persist across re-renders (e.g. when
 * the user switches a tab and the MutationObserver fires).
 */
export function renderLabels(
  overlay: HTMLElement,
  configMap: EnrichedConfigMap | null,
  createEditControlsFn?: (slotInfo: SlotInfo) => HTMLElement | null,
  onConfigChange?: OnSlotChange
): void {
  const views = discoverViews();

  // Create SVG for connection lines
  const svg = createSvgOverlay();
  overlay.appendChild(svg);

  // Group views by slot
  const { groups, ungrouped } = groupBySlot(views, configMap);

  const allCards: PlacedCard[] = [];

  // One card per slot group
  for (const group of groups) {
    const editEl = createEditControlsFn
      ? createEditControlsFn(group.slotInfo)
      : null;

    const card = createSlotCard(group, editEl, onConfigChange);
    const key = cardKey(group, null);
    overlay.appendChild(card);

    allCards.push({
      card,
      region: group.region,
      targetViews: group.views,
      x: 0,
      y: 0,
      key,
    });
  }

  // Individual cards for ungrouped views
  for (const ug of ungrouped) {
    const card = createUngroupedCard(ug.view);
    const key = cardKey(null, ug.view);
    overlay.appendChild(card);

    allCards.push({
      card,
      region: "bottom",
      targetViews: [ug.view],
      x: 0,
      y: 0,
      key,
    });
  }

  // Layout: restore cached positions; only compute for new cards
  const uncached: PlacedCard[] = [];
  for (const c of allCards) {
    const cached = positionCache.get(c.key);
    if (cached) {
      c.x = cached.x;
      c.y = cached.y;
    } else {
      uncached.push(c);
    }
  }

  // Only run layout for cards that don't have a cached position
  if (uncached.length > 0) {
    initialPositions(uncached);
    // Only resolve collisions among the new cards (don't disturb existing ones)
    resolveCollisions(uncached);
  }

  applyPositions(allCards);

  // Save positions to cache
  for (const c of allCards) {
    positionCache.set(c.key, { x: c.x, y: c.y });
  }

  // Draw lines immediately + correction after transforms settle
  drawConnections(svg, allCards);
  const drawTimer = setTimeout(() => {
    drawConnections(svg, allCards);
  }, 500);

  // Redraw lines when a card is dragged, and update cache
  for (const c of allCards) {
    c.card.addEventListener("breadboard:moved", () => {
      // Update cache from current DOM position
      c.x = c.card.offsetLeft;
      c.y = c.card.offsetTop;
      positionCache.set(c.key, { x: c.x, y: c.y });
      drawConnections(svg, allCards);
    });
  }

  // Store the timer cleanup on the overlay for teardown
  (overlay as any).__breadboardDrawTimer = drawTimer;
}
