import type { Plugin } from "vite";
import { builtins } from "./importmap-plugin.js";
import { getIsolatedBootstrapHtml } from "../isolation/isolated-bootstrap-html.js";

export function serviceworker(options?: { entry?: string }): Plugin {
  const entrySpecifier =
    options?.entry ?? "@inkandswitch/patchwork-bootloader/service-worker";
  const isolatedEntrySpecifier =
    "@inkandswitch/patchwork-bootloader/isolation/isolated-service-worker";

  // Module IDs whose bare imports should be externalized to /packages/*.js
  const swModuleIds = new Set<string>();

  return {
    name: "@patchwork/service-worker",
    enforce: "pre",
    async buildStart() {
      // Host service worker
      const resolved = await this.resolve(entrySpecifier);
      swModuleIds.add(resolved!.id);
      this.emitFile({
        type: "chunk",
        id: resolved!.id,
        fileName: "service-worker.js",
      });

      // Isolated service worker (for cross-origin tool iframes)
      const isolatedResolved = await this.resolve(isolatedEntrySpecifier);
      swModuleIds.add(isolatedResolved!.id);
      this.emitFile({
        type: "chunk",
        id: isolatedResolved!.id,
        fileName: "isolated-service-worker.js",
      });

      // sw-resolve is imported by both SWs — its bare imports also need externalizing
      const swResolve = await this.resolve(
        "@inkandswitch/patchwork-bootloader/sw-resolve"
      );
      if (swResolve) swModuleIds.add(swResolve.id);

      // Bootstrap HTML for isolated iframes
      this.emitFile({
        type: "asset",
        fileName: "isolated.html",
        source: getIsolatedBootstrapHtml(),
      });
    },
    resolveId(source, importer) {
      if (importer && swModuleIds.has(importer) && source in builtins) {
        return { id: builtins[source], external: true };
      }
    },
  };
}
