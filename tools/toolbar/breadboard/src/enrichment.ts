import type {
  DiscoveredView,
  EnrichedConfigMap,
  PatchworkViewElement,
  SlotInfo,
} from "./types.js";

/**
 * Slot definitions: config field name -> metadata.
 * This is the cooperative piece — we know the shape of the account doc.
 */
const SLOT_DEFINITIONS: { fieldName: string; kind: "single" | "array" }[] = [
  { fieldName: "frameToolId", kind: "single" },
  { fieldName: "accountSidebarToolId", kind: "single" },
  { fieldName: "contextSidebarToolId", kind: "single" },
  { fieldName: "contextToolIds", kind: "array" },
  { fieldName: "documentToolbarToolIds", kind: "array" },
];

/**
 * Read the account document and build a map from tool ID to SlotInfo.
 * Optional/cooperative: returns null on failure.
 */
export async function tryReadAccountDoc(
  views: DiscoveredView[],
  toolElement: PatchworkViewElement
): Promise<EnrichedConfigMap | null> {
  try {
    const repo = toolElement.repo;
    if (!repo) return null;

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
          currentValue: value,
        });
      } else if (def.kind === "array" && Array.isArray(value)) {
        for (const id of value) {
          if (typeof id === "string") {
            map.set(id, {
              fieldName: def.fieldName,
              kind: def.kind,
              currentValue: value as string[],
            });
          }
        }
      }
    }

    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

/** Get the account doc URL from the root patchwork-view */
export function getAccountDocUrl(views: DiscoveredView[]): string | null {
  const rootView = views.find((v) => v.depth === 0);
  return rootView?.docUrl ?? null;
}
