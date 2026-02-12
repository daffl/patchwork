import type { DiscoveredView, SlotInfo, OnSlotChange } from "./types.js";

const CARD_STYLE = `
  position: absolute; background: rgba(18, 18, 30, 0.94); color: #ccc;
  font: 11px/1.5 "SF Mono", "JetBrains Mono", "Fira Code", monospace;
  padding: 6px 10px; border-radius: 6px; z-index: 10000; pointer-events: auto;
  border: 1px solid rgba(120, 140, 255, 0.25); max-width: 260px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.3); cursor: grab; user-select: none;
  transition: border-color 0.15s;
`;

const INPUT_STYLE = `
  background: rgba(40, 40, 60, 0.9); color: #ccc;
  border: 1px solid rgba(120, 140, 255, 0.15); border-radius: 3px;
  font: 10px/1.4 "SF Mono", monospace; padding: 2px 4px; width: 100%;
  outline: none; box-sizing: border-box;
`;

// Hover highlighting: cards sharing the same doc-url light up together
const docUrlCards = new Map<string, Set<HTMLElement>>();

export function clearDocUrlRegistry(): void { docUrlCards.clear(); }

function highlightDocUrl(url: string, on: boolean): void {
  for (const card of docUrlCards.get(url) ?? []) {
    card.style.borderColor = on ? "rgba(122, 154, 106, 0.7)" : "rgba(120, 140, 255, 0.25)";
  }
}

function editableField(
  label: string, value: string, color: string,
  onCommit: (v: string) => void,
  onHover?: { in: () => void; out: () => void }
): HTMLElement {
  const row = document.createElement("div");
  row.style.cssText = "margin-bottom: 3px;";

  const lbl = document.createElement("div");
  lbl.style.cssText = "color: #666; font-size: 9px; margin-bottom: 1px;";
  lbl.textContent = label;
  row.appendChild(lbl);

  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.style.cssText = INPUT_STYLE;
  input.style.color = color;
  input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); });
  input.addEventListener("blur", () => { if (input.value !== value) onCommit(input.value); });
  if (onHover) {
    input.addEventListener("mouseenter", onHover.in);
    input.addEventListener("mouseleave", onHover.out);
    input.addEventListener("focus", onHover.in);
    input.addEventListener("blur", onHover.out);
  }

  row.appendChild(input);
  return row;
}

export function createViewCard(
  view: DiscoveredView,
  slotInfo: SlotInfo | null,
  onConfigChange: OnSlotChange | null,
  arrayEditor: HTMLElement | null
): HTMLElement {
  const card = document.createElement("div");
  card.style.cssText = CARD_STYLE;

  if (view.docUrl) {
    let set = docUrlCards.get(view.docUrl);
    if (!set) { set = new Set(); docUrlCards.set(view.docUrl, set); }
    set.add(card);
  }

  if (slotInfo) {
    const el = document.createElement("div");
    el.style.cssText = "color: #666; font-size: 9px; margin-bottom: 2px;";
    el.textContent = slotInfo.fieldName + (slotInfo.kind === "array" ? " []" : "");
    card.appendChild(el);
  }

  card.appendChild(editableField("tool-id", view.toolId ?? "", "#8ba4ff", (val) => {
    val ? view.element.setAttribute("tool-id", val) : view.element.removeAttribute("tool-id");
    if (slotInfo?.kind === "single" && onConfigChange) onConfigChange(slotInfo.fieldName, val);
  }));

  const docUrl = view.docUrl ?? "";
  card.appendChild(editableField("doc-url", docUrl, "#7a9a6a", (val) => {
    val ? view.element.setAttribute("doc-url", val) : view.element.removeAttribute("doc-url");
  }, docUrl ? { in: () => highlightDocUrl(docUrl, true), out: () => highlightDocUrl(docUrl, false) } : undefined));

  if (arrayEditor) card.appendChild(arrayEditor);

  makeDraggable(card);
  return card;
}

function makeDraggable(card: HTMLElement): void {
  let sx = 0, sy = 0, sl = 0, st = 0;
  card.addEventListener("mousedown", (e: MouseEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "SELECT" || tag === "BUTTON" || tag === "OPTION" || tag === "INPUT") return;
    e.preventDefault(); e.stopPropagation();
    sx = e.clientX; sy = e.clientY; sl = card.offsetLeft; st = card.offsetTop;
    card.style.cursor = "grabbing";
    const move = (ev: MouseEvent) => {
      card.style.left = `${sl + ev.clientX - sx}px`;
      card.style.top = `${st + ev.clientY - sy}px`;
      card.dispatchEvent(new CustomEvent("breadboard:moved"));
    };
    const up = () => { card.style.cursor = "grab"; document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });
}
