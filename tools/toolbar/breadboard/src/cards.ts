import type { DiscoveredView, SlotInfo, OnSlotChange } from "./types.js";

// ============================================================================
// Style constants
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
  transition: border-color 0.15s;
`;

const INPUT_STYLE = `
  background: rgba(40, 40, 60, 0.9); color: #ccc;
  border: 1px solid rgba(120, 140, 255, 0.15); border-radius: 3px;
  font: 10px/1.4 "SF Mono", monospace; padding: 2px 4px; width: 100%;
  outline: none; box-sizing: border-box;
`;

// ============================================================================
// Doc-URL hover highlighting
// ============================================================================

/**
 * Registry of all doc-url elements by URL value.
 * When hovering one, all others with the same URL get highlighted.
 */
const docUrlRegistry = new Map<string, Set<HTMLElement>>();

function registerDocUrlElement(url: string, card: HTMLElement): void {
  if (!url) return;
  let set = docUrlRegistry.get(url);
  if (!set) {
    set = new Set();
    docUrlRegistry.set(url, set);
  }
  set.add(card);
}

function highlightMatchingDocUrls(url: string): void {
  const set = docUrlRegistry.get(url);
  if (!set) return;
  for (const card of set) {
    card.style.borderColor = "rgba(122, 154, 106, 0.7)";
  }
}

function unhighlightMatchingDocUrls(url: string): void {
  const set = docUrlRegistry.get(url);
  if (!set) return;
  for (const card of set) {
    card.style.borderColor = "rgba(120, 140, 255, 0.25)";
  }
}

/** Clear the doc-url registry (call between renders) */
export function clearDocUrlRegistry(): void {
  docUrlRegistry.clear();
}

// ============================================================================
// Editable field
// ============================================================================

function createEditableField(
  label: string,
  value: string,
  color: string,
  onCommit: (newValue: string) => void,
  onHoverIn?: () => void,
  onHoverOut?: () => void
): HTMLElement {
  const row = document.createElement("div");
  row.style.cssText = "margin-bottom: 3px;";

  const labelEl = document.createElement("div");
  labelEl.style.cssText = "color: #666; font-size: 9px; margin-bottom: 1px;";
  labelEl.textContent = label;
  row.appendChild(labelEl);

  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.style.cssText = INPUT_STYLE;
  input.style.color = color;

  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") input.blur();
  });
  input.addEventListener("blur", () => {
    if (input.value !== value) onCommit(input.value);
  });

  if (onHoverIn && onHoverOut) {
    input.addEventListener("mouseenter", onHoverIn);
    input.addEventListener("mouseleave", onHoverOut);
    input.addEventListener("focus", onHoverIn);
    input.addEventListener("blur", () => { onHoverOut(); });
  }

  row.appendChild(input);
  return row;
}

// ============================================================================
// Card creation: one uniform card per view
// ============================================================================

export function createViewCard(
  view: DiscoveredView,
  slotInfo: SlotInfo | null,
  onConfigChange: OnSlotChange | null,
  arrayEditor: HTMLElement | null
): HTMLElement {
  const card = document.createElement("div");
  card.style.cssText = CARD_BASE;

  // Register card for doc-url highlighting
  if (view.docUrl) {
    registerDocUrlElement(view.docUrl, card);
  }

  // Config field label (cooperative enrichment)
  if (slotInfo) {
    const fieldEl = document.createElement("div");
    fieldEl.style.cssText = "color: #666; font-size: 9px; margin-bottom: 2px;";
    fieldEl.textContent = slotInfo.fieldName;
    if (slotInfo.kind === "array") fieldEl.textContent += " []";
    card.appendChild(fieldEl);
  }

  // Editable tool-id
  card.appendChild(
    createEditableField("tool-id", view.toolId ?? "", "#8ba4ff", (val) => {
      // Empty string → remove attribute so patchwork-view falls back to default tool
      // (patchwork-view uses `toolId ?? fallbackId` which only catches null, not "")
      if (val) {
        view.element.setAttribute("tool-id", val);
      } else {
        view.element.removeAttribute("tool-id");
      }
      if (slotInfo?.kind === "single" && onConfigChange) {
        onConfigChange(slotInfo.fieldName, val);
      }
    })
  );

  // Editable doc-url with hover highlighting
  const docUrl = view.docUrl ?? "";
  card.appendChild(
    createEditableField(
      "doc-url", docUrl, "#7a9a6a",
      (val) => {
        if (val) {
          view.element.setAttribute("doc-url", val);
        } else {
          view.element.removeAttribute("doc-url");
        }
      },
      () => { if (docUrl) highlightMatchingDocUrls(docUrl); },
      () => { if (docUrl) unhighlightMatchingDocUrls(docUrl); }
    )
  );

  // Array editor (collapsed dropdown for array config slots)
  if (arrayEditor) {
    card.appendChild(arrayEditor);
  }

  makeDraggable(card);
  return card;
}

// ============================================================================
// Drag handling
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
