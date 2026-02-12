import type { PlacedCard } from "./types.js";

/** Create a full-viewport SVG overlay for connection lines */
export function createSvgOverlay(): SVGSVGElement {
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

/**
 * Draw connection lines from each card to its patchwork-view element.
 * Uses fresh getBoundingClientRect() calls to handle CSS transforms.
 */
export function drawConnections(
  svg: SVGSVGElement,
  cards: PlacedCard[]
): void {
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  for (const c of cards) {
    const cardRect = c.card.getBoundingClientRect();
    const elemRect = c.view.element.getBoundingClientRect();

    // Skip if either element is not visible
    if (cardRect.width === 0 || elemRect.width === 0) continue;

    // Card center
    const cx = cardRect.left + cardRect.width / 2;
    const cy = cardRect.top + cardRect.height / 2;

    // Element center
    const ex = elemRect.left + elemRect.width / 2;
    const ey = elemRect.top + elemRect.height / 2;

    // Find the closest edges for the connection
    const { x: cardEdgeX, y: cardEdgeY } = closestEdgePoint(cardRect, ex, ey);
    const { x: elemEdgeX, y: elemEdgeY } = closestEdgePoint(elemRect, cx, cy);

    drawLine(svg, cardEdgeX, cardEdgeY, elemEdgeX, elemEdgeY);
  }
}

/** Find the point on a rect's edge closest to a target point */
function closestEdgePoint(
  rect: DOMRect,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;

  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
    return { x: rect.left + rect.width / 2, y: rect.top };
  }

  // Find intersection with rect edges
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx * hh > absDy * hw) {
    // Intersects left or right edge
    const sign = dx > 0 ? 1 : -1;
    return {
      x: cx + sign * hw,
      y: cy + (dy * hw) / absDx,
    };
  } else {
    // Intersects top or bottom edge
    const sign = dy > 0 ? 1 : -1;
    return {
      x: cx + (dx * hh) / absDy,
      y: cy + sign * hh,
    };
  }
}
