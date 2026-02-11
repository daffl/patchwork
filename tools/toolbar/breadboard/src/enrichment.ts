import type { DiscoveredView, ConfigMap, PatchworkViewElement } from "./types.js";

/**
 * Known config fields in the account document that map tool IDs to frame slots.
 * This is the cooperative piece — we try to read these fields to enrich labels.
 */
const CONFIG_FIELDS = [
  "frameToolId",
  "accountSidebarToolId",
  "contextSidebarToolId",
  "contextToolIds",
  "documentToolbarToolIds",
] as const;

/**
 * Attempt to read the account document and build a map from tool ID
 * to the config field name that references it.
 *
 * This is optional/cooperative: if anything fails, we return null
 * and the breadboard still works purely from DOM queries.
 */
export async function tryReadAccountDoc(
  views: DiscoveredView[],
  toolElement: PatchworkViewElement
): Promise<ConfigMap | null> {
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

    // Build a map: toolId -> config field name
    const map: ConfigMap = new Map();

    for (const field of CONFIG_FIELDS) {
      const value = doc[field];
      if (typeof value === "string") {
        map.set(value, field);
      } else if (Array.isArray(value)) {
        for (const id of value) {
          if (typeof id === "string") {
            map.set(id, field);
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
