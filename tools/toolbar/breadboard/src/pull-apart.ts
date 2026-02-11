import type { DiscoveredView, StyleOriginals } from "./types.js";

/** Store original inline style values before overwriting */
export function storeAndSet(
  originals: StyleOriginals,
  el: HTMLElement,
  styles: Record<string, string>
): void {
  const existing = originals.get(el) ?? {};
  for (const [prop, value] of Object.entries(styles)) {
    // Only store the original if we haven't already saved it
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
 * Apply the pull-apart effect: scale down the frame layout,
 * add gaps, outline each patchwork-view section, and dim content.
 */
export function applyPullApart(
  views: DiscoveredView[],
  originals: StyleOriginals
): void {
  // Find the root patchwork-view (depth 0) — this is the frame itself
  const rootViews = views.filter((v) => v.depth === 0);
  const rootView = rootViews[0]?.element;

  // The frame's layout container is the first child of the root patchwork-view
  const frameContainer = rootView?.firstElementChild as HTMLElement | null;

  if (frameContainer) {
    storeAndSet(originals, frameContainer, {
      transform: "scale(0.72)",
      "transform-origin": "center center",
      transition:
        "transform 0.4s ease, gap 0.4s ease, padding 0.4s ease, opacity 0.4s ease",
      gap: "32px",
      padding: "40px",
    });
  }

  // Outline and dim each nested patchwork-view (depth > 0)
  for (const v of views) {
    if (v.depth > 0) {
      storeAndSet(originals, v.element, {
        outline: "2px dashed rgba(120, 140, 255, 0.4)",
        "outline-offset": "4px",
        "border-radius": "6px",
      });
    }
  }

  // Dim the inner content of the root frame
  if (frameContainer) {
    const children = frameContainer.children;
    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement;
      storeAndSet(originals, child, {
        opacity: "0.5",
        filter: "saturate(0.4)",
        "pointer-events": "none",
        transition: "opacity 0.4s ease, filter 0.4s ease",
      });
    }
  }
}
