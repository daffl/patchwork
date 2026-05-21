import "./global.css";

import { bootPatchworkSite } from "@inkandswitch/patchwork-bootloader/site";
import type { AutomergeUrl } from "@automerge/automerge-repo";

// Published tools are registered in this module-settings doc via
// `pnpm register` from each tool's own repo (see patchwork-tools and
// patchwork-core). Can be overridden for development or forked tool sets
// by setting `localStorage.defaultToolsUrl` to another automerge: URL.
const DEFAULT_MODULES_URL =
  "automerge:2uZrhZ7G2NJxryZSMWSdDNFCke8C" as AutomergeUrl;

await bootPatchworkSite({
  defaultModulesUrl: DEFAULT_MODULES_URL,
  accountStorageKey: "tinyPatchworkAccountUrl",
  titleSuffix: "patchwork",
  resolveToolOrigin: import.meta.env.VITE_ISOLATED_DEV
    ? resolveToolOriginDev
    : resolveToolOrigin,
});

/**
 * Production origin resolver — derives a unique subdomain from each tool ID
 * using the current host as the base domain.
 *
 * Tool IDs are sanitised to valid subdomain labels and prefixed with
 * "isolated-" so deployment routing can distinguish sterile isolated origins
 * from the main application host.
 *
 * Example: toolId "chee/sideboard" on host "patchwork.example.com"
 *        → "https://isolated-chee-sideboard.patchwork.example.com"
 */

function toolIdToSubdomain(toolId: string): string {
  return toolId
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveToolOrigin(toolId: string): string {
  const subdomain = toolIdToSubdomain(toolId);
  if (!subdomain) {
    throw new Error(`Tool ID "${toolId}" produces an empty subdomain`);
  }
  const { protocol, hostname, port } = window.location;
  const portSuffix = port ? `:${port}` : "";
  return `${protocol}//isolated-${subdomain}.${hostname}${portSuffix}`;
}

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
