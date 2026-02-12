import type { PlacedCard, DiscoveredView } from "./types.js";

// ============================================================================
// Position cache: persists card positions across re-renders
// ============================================================================

const positionCache = new Map<string, { x: number; y: number }>();

/** Clear the position cache (call on deactivate) */
export function clearPositionCache(): void {
  positionCache.clear();
}

/** Stable key for a card based on the view's identity */
export function viewKey(v: DiscoveredView): string {
  if (v.toolId) return `tool:${v.toolId}`;
  if (v.docUrl) return `doc:${v.docUrl}`;
  return `elem:${Math.random()}`;
}

// ============================================================================
// Initial positioning
// ============================================================================

/**
 * Compute initial positions for cards that don't have cached positions.
 * Places cards near their corresponding element with some offset.
 */
export function initialPositions(cards: PlacedCard[]): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 10;

  for (const c of cards) {
    const elemRect = c.view.element.getBoundingClientRect();
    const elemCx = elemRect.left + elemRect.width / 2;
    const elemCy = elemRect.top + elemRect.height / 2;

    // Place card offset from the element, biased toward the nearest edge
    if (elemCx < vw / 3) {
      // Element is on the left third → card goes further left
      c.x = Math.max(pad, elemRect.left - 270);
      c.y = Math.max(pad, elemCy - 30);
    } else if (elemCx > (2 * vw) / 3) {
      // Element is on the right third → card goes further right
      c.x = Math.min(vw - 270, elemRect.right + 20);
      c.y = Math.max(pad, elemCy - 30);
    } else if (elemCy < vh / 3) {
      // Element is in the top third → card goes above
      c.x = Math.max(pad, elemCx - 120);
      c.y = Math.max(pad, elemRect.top - 100);
    } else {
      // Default: card goes below
      c.x = Math.max(pad, elemCx - 120);
      c.y = Math.min(vh - 80, elemRect.bottom + 20);
    }
  }
}

// ============================================================================
// Collision resolution
// ============================================================================

/** Push overlapping cards apart */
export function resolveCollisions(
  cards: PlacedCard[],
  iterations: number = 8
): void {
  const w = 260;
  const h = 80;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length; j++) {
        const a = cards[i];
        const b = cards[j];
        const overlapX = w - Math.abs(a.x - b.x);
        const overlapY = h - Math.abs(a.y - b.y);

        if (overlapX > 0 && overlapY > 0) {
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
    for (const c of cards) {
      c.x = Math.max(4, Math.min(vw - 200, c.x));
      c.y = Math.max(4, Math.min(vh - 60, c.y));
    }
  }
}

// ============================================================================
// Apply + cache
// ============================================================================

export function applyPositions(cards: PlacedCard[]): void {
  for (const c of cards) {
    c.card.style.left = `${c.x}px`;
    c.card.style.top = `${c.y}px`;
  }
}

/** Restore cached positions. Returns cards that had no cached position. */
export function restoreCachedPositions(cards: PlacedCard[]): PlacedCard[] {
  const uncached: PlacedCard[] = [];
  for (const c of cards) {
    const cached = positionCache.get(c.key);
    if (cached) {
      c.x = cached.x;
      c.y = cached.y;
    } else {
      uncached.push(c);
    }
  }
  return uncached;
}

/** Save current positions to cache */
export function savePositionsToCache(cards: PlacedCard[]): void {
  for (const c of cards) {
    positionCache.set(c.key, { x: c.x, y: c.y });
  }
}

/** Update a single card's cache entry (e.g. after drag) */
export function updateCacheEntry(key: string, x: number, y: number): void {
  positionCache.set(key, { x, y });
}
