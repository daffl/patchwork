import type { PatchworkViewElement, SlotInfo, OnSlotChange } from "./types.js";
import { getRegistry } from "@inkandswitch/patchwork-plugins";

// ============================================================================
// Tool discovery
// ============================================================================

interface ToolOption {
  id: string;
  name: string;
}

function getAllTools(): ToolOption[] {
  try {
    const tools = getRegistry("patchwork:tool")
      .all()
      .map((t: any) => ({ id: t.id as string, name: (t.name || t.id) as string }));
    if (tools.length > 0) {
      return tools.sort((a, b) => a.name.localeCompare(b.name));
    }
  } catch {}

  const seen = new Set<string>();
  const tools: ToolOption[] = [];
  for (const el of Array.from(document.querySelectorAll("patchwork-view"))) {
    const toolId = el.getAttribute("tool-id");
    if (toolId && !seen.has(toolId)) {
      seen.add(toolId);
      tools.push({ id: toolId, name: toolId });
    }
  }
  return tools.sort((a, b) => a.name.localeCompare(b.name));
}

// ============================================================================
// Collapsed array editor: shows field name, expands to edit on click
// ============================================================================

/**
 * Create a collapsed array editor. Shows the field name as a clickable
 * label. Clicking expands a dropdown with the current items (removable)
 * and an add control. Much less visual noise than the always-open tag list.
 */
export function createArrayEditor(
  slotInfo: SlotInfo,
  onChange: OnSlotChange
): HTMLElement | null {
  if (slotInfo.kind !== "array") return null;

  const currentIds = slotInfo.currentValue as string[];
  const container = document.createElement("div");
  container.style.cssText =
    "margin-top: 3px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 3px;";

  // Collapsed summary: clickable to expand
  const summary = document.createElement("div");
  summary.style.cssText = `
    color: #8ba4ff; font-size: 9px; cursor: pointer;
    display: flex; align-items: center; gap: 4px;
  `;
  const arrow = document.createElement("span");
  arrow.textContent = "\u25b6"; // right triangle
  arrow.style.cssText = "font-size: 7px; transition: transform 0.15s;";
  summary.appendChild(arrow);

  const summaryText = document.createElement("span");
  summaryText.textContent = `${currentIds.length} in array`;
  summary.appendChild(summaryText);
  container.appendChild(summary);

  // Expandable detail
  const detail = document.createElement("div");
  detail.style.cssText = "display: none; margin-top: 4px;";

  // Current items as compact removable list
  const itemList = document.createElement("div");
  itemList.style.cssText = "display: flex; flex-direction: column; gap: 2px; margin-bottom: 4px;";

  for (const id of currentIds) {
    const item = document.createElement("div");
    item.style.cssText = `
      display: flex; align-items: center; justify-content: space-between;
      background: rgba(50, 50, 70, 0.5); padding: 1px 6px; border-radius: 3px;
      font-size: 9px; color: #aab;
    `;
    const nameSpan = document.createElement("span");
    nameSpan.textContent = id;
    nameSpan.style.cssText = "overflow: hidden; text-overflow: ellipsis;";
    item.appendChild(nameSpan);

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "\u00d7";
    removeBtn.style.cssText = `
      background: none; border: none; color: #f88; cursor: pointer;
      font-size: 11px; padding: 0 2px; line-height: 1; flex-shrink: 0;
    `;
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      onChange(slotInfo.fieldName, currentIds.filter((v) => v !== id));
    });
    item.appendChild(removeBtn);
    itemList.appendChild(item);
  }
  detail.appendChild(itemList);

  // Add row
  const addRow = document.createElement("div");
  addRow.style.cssText = "display: flex; gap: 3px;";

  const addSelect = document.createElement("select");
  addSelect.style.cssText = `
    background: rgba(40, 40, 60, 0.9); color: #ccc;
    border: 1px solid rgba(120, 140, 255, 0.2); border-radius: 3px;
    font: 9px/1.4 "SF Mono", monospace; padding: 1px 3px; flex: 1;
  `;
  for (const tool of getAllTools()) {
    const opt = document.createElement("option");
    opt.value = tool.id;
    opt.textContent = tool.name;
    addSelect.appendChild(opt);
  }

  const addBtn = document.createElement("button");
  addBtn.textContent = "+";
  addBtn.style.cssText = `
    background: rgba(60, 80, 140, 0.5); color: #aac;
    border: 1px solid rgba(120, 140, 255, 0.3); border-radius: 3px;
    cursor: pointer; font-size: 10px; padding: 0 5px; line-height: 1.6;
  `;
  addBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const newId = addSelect.value;
    if (newId && !currentIds.includes(newId)) {
      onChange(slotInfo.fieldName, [...currentIds, newId]);
    }
  });

  addRow.appendChild(addSelect);
  addRow.appendChild(addBtn);
  detail.appendChild(addRow);
  container.appendChild(detail);

  // Toggle expand/collapse
  let expanded = false;
  summary.addEventListener("click", (e) => {
    e.stopPropagation();
    expanded = !expanded;
    detail.style.display = expanded ? "block" : "none";
    arrow.style.transform = expanded ? "rotate(90deg)" : "";
  });

  return container;
}

// ============================================================================
// Account doc write-back
// ============================================================================

export function createSlotChangeHandler(
  toolElement: PatchworkViewElement,
  accountDocUrl: string | null
): OnSlotChange {
  return async (fieldName: string, newValue: string | string[]) => {
    if (!accountDocUrl) {
      console.warn("[breadboard] No account doc URL, cannot write changes");
      return;
    }
    try {
      const repo = toolElement.repo;
      if (!repo) return;
      const handle = await repo.find(accountDocUrl as any);
      handle.change((doc: any) => {
        doc[fieldName] = newValue;
      });
    } catch (err) {
      console.error("[breadboard] Failed to write slot change:", err);
    }
  };
}
