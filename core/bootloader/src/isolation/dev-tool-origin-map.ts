/**
 * DEV ONLY — Maps tool IDs to localhost origins for isolated iframe development.
 *
 * In production, origins will be derived deterministically from tool IDs
 * (e.g., via subdomain hashing) with no mapping needed. This file exists
 * only to support local development with multiple Vite dev servers.
 */

const DEV_TOOL_PORTS: Record<string, number> = {
  raw: 5180,
  "new-file": 5181,
  "folder-viewer": 5182,
  "chee/sideboard": 5183,
  tldraw4: 5184,
  "codemirror-base": 5185,
};

export function resolveToolOriginDev(toolId: string): string {
  const port = DEV_TOOL_PORTS[toolId];
  if (!port) {
    throw new Error(
      `No dev port mapped for tool "${toolId}". Add it to DEV_TOOL_PORTS in dev/tool-origin-map.ts`
    );
  }
  return `http://localhost:${port}`;
}
