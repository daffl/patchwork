import type {
  DiscoveredView,
  EnrichedConfigMap,
  PatchworkViewElement,
  Region,
  SlotInfo,
} from "./types.js";

/**
 * Slot definitions: config field name -> metadata about the slot.
 * This is the cooperative piece — we know the shape of the account doc.
 */
const SLOT_DEFINITIONS: {
  fieldName: string;
  kind: "single" | "array";
  region: Region;
}[] = [
  { fieldName: "frameToolId", kind: "single", region: "bottom" },
  { fieldName: "accountSidebarToolId", kind: "single", region: "left" },
  { fieldName: "contextSidebarToolId", kind: "single", region: "right" },
  { fieldName: "contextToolIds", kind: "array", region: "right" },
  { fieldName: "documentToolbarToolIds", kind: "array", region: "top" },
];

/**
 * Attempt to read the account document and build an enriched config map.
 *
 * Returns a map from tool ID to SlotInfo, which includes:
 * - The config field name
 * - Whether it's a single or array slot
 * - Which region to position the label in
 * - The current value(s)
 *
 * This is optional/cooperative: if anything fails, we return null
 * and the breadboard still works purely from DOM queries.
 */
export async function tryReadAccountDoc(
  views: DiscoveredView[],
  toolElement: PatchworkViewElement
): Promise<EnrichedConfigMap | null> {
  try {
    const repo = toolElement.repo;
    if (!repo) return null;

    // Find the root patchwork-view (depth 0) to get the account doc URL
    const rootView = views.find((v) => v.depth === 0);
    const accountUrl = rootView?.docUrl;
    if (!accountUrl) return null;

    const handle = await repo.find(accountUrl as any);
    const doc = handle.doc() as Record<string, unknown> | undefined;
    if (!doc) return null;

    const map: EnrichedConfigMap = new Map();

    for (const def of SLOT_DEFINITIONS) {
      const value = doc[def.fieldName];

      if (def.kind === "single" && typeof value === "string") {
        map.set(value, {
          fieldName: def.fieldName,
          kind: def.kind,
          region: def.region,
          currentValue: value,
        });
      } else if (def.kind === "array" && Array.isArray(value)) {
        for (const id of value) {
          if (typeof id === "string") {
            map.set(id, {
              fieldName: def.fieldName,
              kind: def.kind,
              region: def.region,
              currentValue: value as string[],
            });
          }
        }
      }
    }

    return map.size > 0 ? map : null;
  } catch {
    // Cooperative layer is optional — silent failure
    return null;
  }
}

/**
 * Get the account doc URL by finding the root patchwork-view.
 * Returns null if not found.
 */
export function getAccountDocUrl(views: DiscoveredView[]): string | null {
  const rootView = views.find((v) => v.depth === 0);
  return rootView?.docUrl ?? null;
}
