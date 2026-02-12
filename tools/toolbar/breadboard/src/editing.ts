import type {
  PatchworkViewElement,
  SlotInfo,
  OnSlotChange,
  DiscoveredView,
} from "./types.js";

// ============================================================================
// Tool discovery (adversarial — reads from global plugin registry)
// ============================================================================

interface ToolOption {
  id: string;
  name: string;
}

/**
 * Discover available tools from the global plugin registry.
 * This is adversarial — we access the registry directly without
 * importing from patchwork-plugins at runtime (it's provided by the host).
 */
function getAvailableTools(): ToolOption[] {
  try {
    // The registry is a global, provided by the host's import map.
    // We access it dynamically to avoid a hard dependency.
    const registries = (globalThis as any).__patchwork_registries__;
    if (!registries) return [];

    const toolRegistry = registries.get?.("patchwork:tool");
    if (!toolRegistry) return [];

    return toolRegistry
      .all()
      .map((t: any) => ({ id: t.id, name: t.name || t.id }))
      .sort((a: ToolOption, b: ToolOption) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

/**
 * Try a different way to get tools — by querying the DOM for all
 * patchwork-view elements and collecting unique tool IDs.
 * This is a fallback if the registry isn't accessible.
 */
function getToolsFromDOM(): ToolOption[] {
  const views = document.querySelectorAll("patchwork-view");
  const seen = new Set<string>();
  const tools: ToolOption[] = [];

  for (const el of Array.from(views)) {
    const toolId = el.getAttribute("tool-id");
    if (toolId && !seen.has(toolId)) {
      seen.add(toolId);
      tools.push({ id: toolId, name: toolId });
    }
  }

  return tools.sort((a, b) => a.name.localeCompare(b.name));
}

function getAllTools(): ToolOption[] {
  const fromRegistry = getAvailableTools();
  return fromRegistry.length > 0 ? fromRegistry : getToolsFromDOM();
}

// ============================================================================
// Edit controls
// ============================================================================

/**
 * Create edit controls for a slot.
 *
 * - Single slots: a <select> dropdown
 * - Array slots: a tag-style list with an add dropdown
 */
export function createEditControls(
  slotInfo: SlotInfo,
  onChange: OnSlotChange
): HTMLElement {
  const container = document.createElement("div");
  container.style.cssText =
    "margin-top: 6px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 6px;";

  if (slotInfo.kind === "single") {
    createSingleSelect(container, slotInfo, onChange);
  } else {
    createArrayEditor(container, slotInfo, onChange);
  }

  return container;
}

function createSingleSelect(
  container: HTMLElement,
  slotInfo: SlotInfo,
  onChange: OnSlotChange
): void {
  const select = document.createElement("select");
  select.style.cssText = `
    background: rgba(40, 40, 60, 0.9);
    color: #ccc;
    border: 1px solid rgba(120, 140, 255, 0.2);
    border-radius: 4px;
    font: 10px/1.4 "SF Mono", monospace;
    padding: 2px 4px;
    width: 100%;
    cursor: pointer;
  `;

  const tools = getAllTools();
  const currentValue = slotInfo.currentValue as string;

  for (const tool of tools) {
    const opt = document.createElement("option");
    opt.value = tool.id;
    opt.textContent = tool.name;
    opt.selected = tool.id === currentValue;
    select.appendChild(opt);
  }

  // If current value isn't in the list, add it
  if (!tools.find((t) => t.id === currentValue)) {
    const opt = document.createElement("option");
    opt.value = currentValue;
    opt.textContent = currentValue;
    opt.selected = true;
    select.insertBefore(opt, select.firstChild);
  }

  select.addEventListener("change", () => {
    onChange(slotInfo.fieldName, select.value);
  });

  container.appendChild(select);
}

function createArrayEditor(
  container: HTMLElement,
  slotInfo: SlotInfo,
  onChange: OnSlotChange
): void {
  const currentIds = slotInfo.currentValue as string[];

  // Render current items as removable tags
  const tagList = document.createElement("div");
  tagList.style.cssText =
    "display: flex; flex-wrap: wrap; gap: 3px; margin-bottom: 4px;";

  function renderTags() {
    tagList.innerHTML = "";
    for (const id of currentIds) {
      const tag = document.createElement("span");
      tag.style.cssText = `
        display: inline-flex; align-items: center; gap: 3px;
        background: rgba(60, 60, 90, 0.7);
        color: #aab;
        font-size: 9px;
        padding: 1px 5px;
        border-radius: 3px;
      `;
      tag.textContent = id;

      const removeBtn = document.createElement("button");
      removeBtn.textContent = "\u00d7";
      removeBtn.style.cssText = `
        background: none; border: none; color: #f88;
        cursor: pointer; font-size: 11px; padding: 0 1px;
        line-height: 1;
      `;
      removeBtn.addEventListener("click", () => {
        const newValue = currentIds.filter((v) => v !== id);
        onChange(slotInfo.fieldName, newValue);
      });
      tag.appendChild(removeBtn);
      tagList.appendChild(tag);
    }
  }
  renderTags();
  container.appendChild(tagList);

  // Add dropdown
  const addRow = document.createElement("div");
  addRow.style.cssText = "display: flex; gap: 3px;";

  const addSelect = document.createElement("select");
  addSelect.style.cssText = `
    background: rgba(40, 40, 60, 0.9);
    color: #ccc;
    border: 1px solid rgba(120, 140, 255, 0.2);
    border-radius: 4px;
    font: 9px/1.4 "SF Mono", monospace;
    padding: 1px 3px;
    flex: 1;
  `;

  const tools = getAllTools();
  for (const tool of tools) {
    const opt = document.createElement("option");
    opt.value = tool.id;
    opt.textContent = tool.name;
    addSelect.appendChild(opt);
  }

  const addBtn = document.createElement("button");
  addBtn.textContent = "+";
  addBtn.style.cssText = `
    background: rgba(60, 80, 140, 0.5);
    color: #aac;
    border: 1px solid rgba(120, 140, 255, 0.3);
    border-radius: 4px;
    cursor: pointer;
    font-size: 11px;
    padding: 0 6px;
    line-height: 1.6;
  `;
  addBtn.addEventListener("click", () => {
    const newId = addSelect.value;
    if (newId && !currentIds.includes(newId)) {
      const newValue = [...currentIds, newId];
      onChange(slotInfo.fieldName, newValue);
    }
  });

  addRow.appendChild(addSelect);
  addRow.appendChild(addBtn);
  container.appendChild(addRow);
}

// ============================================================================
// Account doc write-back
// ============================================================================

/**
 * Create an OnSlotChange callback that writes changes to the account doc.
 */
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
