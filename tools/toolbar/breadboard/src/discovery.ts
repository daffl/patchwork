import type { DiscoveredView, PatchworkViewElement } from "./types.js";

/** Count how many ancestor elements match a given tag name */
function countAncestors(el: Element, tagName: string): number {
  let count = 0;
  let node = el.parentElement;
  while (node) {
    if (node.tagName?.toLowerCase() === tagName) count++;
    node = node.parentElement;
  }
  return count;
}

/** Adversarially discover all <patchwork-view> elements in the document */
export function discoverViews(): DiscoveredView[] {
  const views = document.querySelectorAll("patchwork-view");
  return Array.from(views).map((el) => ({
    element: el as PatchworkViewElement,
    toolId: el.getAttribute("tool-id"),
    docUrl: el.getAttribute("doc-url"),
    rect: el.getBoundingClientRect(),
    parent: el.parentElement,
    depth: countAncestors(el, "patchwork-view"),
  }));
}

/**
 * Create a MutationObserver that watches for attribute changes on
 * patchwork-view elements and calls the provided callback.
 */
export function observeViewChanges(callback: () => void): MutationObserver {
  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some(
      (m) =>
        m.type === "attributes" &&
        (m.attributeName === "doc-url" || m.attributeName === "tool-id")
    );
    if (relevant) callback();
  });

  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["doc-url", "tool-id"],
  });

  return observer;
}
