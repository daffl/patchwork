import type { DiscoveredView, StyleOriginals } from "./types.js";

/** Store original inline style values before overwriting */
export function storeAndSet(
  originals: StyleOriginals,
  el: HTMLElement,
  styles: Record<string, string>
): void {
  const existing = originals.get(el) ?? {};
  for (const [prop, value] of Object.entries(styles)) {
    if (!(prop in existing)) {
      existing[prop] = el.style.getPropertyValue(prop);
    }
    el.style.setProperty(prop, value);
  }
  originals.set(el, existing);
}

/** Restore all stored original inline styles */
export function restoreAll(originals: StyleOriginals): void {
  for (const [el, styles] of originals) {
    for (const [prop, value] of Object.entries(styles)) {
      if (value) {
        el.style.setProperty(prop, value);
      } else {
        el.style.removeProperty(prop);
      }
    }
  }
  originals.clear();
}

/**
 * Find the frame's layout container element.
 * The root patchwork-view (depth 0) contains the frame tool,
 * whose first child is the layout container.
 */
function findFrameContainer(views: DiscoveredView[]): HTMLElement | null {
  const rootViews = views.filter((v) => v.depth === 0);
  const rootView = rootViews[0]?.element;
  return (rootView?.firstElementChild as HTMLElement) ?? null;
}

/**
 * Generic: walk the DOM tree under a container and add gap to
 * any flex or grid containers found. This ensures nested layouts
 * (e.g. toolbar above document view) also get spacing without
 * needing to know the specific DOM structure.
 */
function spreadFlexContainers(
  root: HTMLElement,
  originals: StyleOriginals
): void {
  const walk = (el: HTMLElement) => {
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i] as HTMLElement;
      if (!child.style) continue;

      const display = getComputedStyle(child).display;
      if (display === "flex" || display === "inline-flex" ||
          display === "grid" || display === "inline-grid") {
        storeAndSet(originals, child, {
          gap: "20px",
          transition: "gap 0.3s ease",
        });
      }
      walk(child);
    }
  };
  walk(root);
}

/**
 * Apply the pull-apart effect in two phases:
 *
 * Phase 1 (immediate): Scale down the frame container to create
 * viewport margins where labels will be placed.
 *
 * Phase 2 (after scale transition): Add gap and padding to
 * spread the sections apart within the scaled-down view.
 *
 * The UI remains fully interactive — no dimming or pointer-events changes.
 *
 * Returns a cleanup function for any timers.
 */
export function applyPullApart(
  views: DiscoveredView[],
  originals: StyleOriginals
): () => void {
  const frameContainer = findFrameContainer(views);
  let phaseTimer: ReturnType<typeof setTimeout> | null = null;

  if (frameContainer) {
    // Phase 1: zoom out
    storeAndSet(originals, frameContainer, {
      transition:
        "transform 0.4s ease, gap 0.3s ease 0.2s, padding 0.3s ease 0.2s",
      transform: "scale(0.65)",
      "transform-origin": "center center",
    });

    // Phase 2: spread apart (staggered via CSS transition-delay above,
    // but we also need to set the values after a tick so the browser
    // sees the transition)
    phaseTimer = setTimeout(() => {
      storeAndSet(originals, frameContainer, {
        gap: "40px",
        padding: "48px",
      });

      // Generic: find all flex/grid containers within the frame
      // and add gap to them so nested sections also spread apart
      spreadFlexContainers(frameContainer, originals);
    }, 50);
  }

  // Outline each nested patchwork-view section (depth > 0)
  for (const v of views) {
    if (v.depth > 0) {
      storeAndSet(originals, v.element, {
        outline: "2px dashed rgba(120, 140, 255, 0.35)",
        "outline-offset": "6px",
        "border-radius": "6px",
        transition: "outline 0.3s ease",
      });
    }
  }

  return () => {
    if (phaseTimer !== null) clearTimeout(phaseTimer);
  };
}
