import type { PatchworkViewElement, SlotInfo, OnSlotChange } from "./types.js";
import { getRegistry } from "@inkandswitch/patchwork-plugins";

// ============================================================================
// Tool discovery
// ============================================================================

interface ToolOption {
  id: string;
  name: string;
}

/**
 * Get available tools from the plugin registry.
 * Falls back to scanning the DOM if the registry isn't available.
 */
function getAllTools(): ToolOption[] {
  try {
    const tools = getRegistry("patchwork:tool")
      .all()
      .map((t: any) => ({ id: t.id as string, name: (t.name || t.id) as string }));
    if (tools.length > 0) {
      return tools.sort((a, b) => a.name.localeCompare(b.name));
    }
  } catch {
    // Registry not available
  }

  // Fallback: scan DOM for tool IDs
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
// Array editor (for array config slots like documentToolbarToolIds)
// ============================================================================

/**
 * Create an array editor for a slot: shows current items as removable tags
 * plus an add dropdown. Returns null for non-array slots.
 */
export function createArrayEditor(
  slotInfo: SlotInfo,
  onChange: OnSlotChange
): HTMLElement | null {
  if (slotInfo.kind !== "array") return null;

  const currentIds = slotInfo.currentValue as string[];
  const container = document.createElement("div");
  container.style.cssText =
    "margin-top: 4px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 4px;";

  // Tags
  const tagList = document.createElement("div");
  tagList.style.cssText =
    "display: flex; flex-wrap: wrap; gap: 3px; margin-bottom: 4px;";

  for (const id of currentIds) {
    const tag = document.createElement("span");
    tag.style.cssText = `
      display: inline-flex; align-items: center; gap: 3px;
      background: rgba(60, 60, 90, 0.7); color: #aab;
      font-size: 9px; padding: 1px 5px; border-radius: 3px;
    `;
    tag.textContent = id;

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "\u00d7";
    removeBtn.style.cssText = `
      background: none; border: none; color: #f88;
      cursor: pointer; font-size: 11px; padding: 0 1px; line-height: 1;
    `;
    removeBtn.addEventListener("click", () => {
      onChange(slotInfo.fieldName, currentIds.filter((v) => v !== id));
    });
    tag.appendChild(removeBtn);
    tagList.appendChild(tag);
  }
  container.appendChild(tagList);

  // Add row
  const addRow = document.createElement("div");
  addRow.style.cssText = "display: flex; gap: 3px;";

  const addSelect = document.createElement("select");
  addSelect.style.cssText = `
    background: rgba(40, 40, 60, 0.9); color: #ccc;
    border: 1px solid rgba(120, 140, 255, 0.2); border-radius: 4px;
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
    border: 1px solid rgba(120, 140, 255, 0.3); border-radius: 4px;
    cursor: pointer; font-size: 11px; padding: 0 6px; line-height: 1.6;
  `;
  addBtn.addEventListener("click", () => {
    const newId = addSelect.value;
    if (newId && !currentIds.includes(newId)) {
      onChange(slotInfo.fieldName, [...currentIds, newId]);
    }
  });

  addRow.appendChild(addSelect);
  addRow.appendChild(addBtn);
  container.appendChild(addRow);

  return container;
}

// ============================================================================
// Account doc write-back
// ============================================================================

/** Create a callback that writes slot changes to the account doc */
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
