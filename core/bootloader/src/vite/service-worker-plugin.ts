import type { Plugin } from "vite";
import { builtins } from "./importmap-plugin.js";
import {
  getIsolatedAppHtml,
  getIsolatedShuttleHtml,
} from "../isolation/isolated-bootstrap-html.js";

export function serviceworker(options?: { entry?: string }): Plugin {
  const entrySpecifier =
    options?.entry ?? "@inkandswitch/patchwork-bootloader/service-worker";
  const isolatedSwSpecifier =
    "@inkandswitch/patchwork-bootloader/isolation/isolated-service-worker";
  const isolatedBootSpecifier =
    "@inkandswitch/patchwork-bootloader/isolation/isolated-boot";

  // Module IDs whose bare imports should be externalized to /packages/*.js.
  // This includes service workers and the isolated boot module — all of which
  // run in contexts where bare specifiers must resolve to /packages/ URLs.
  const externalizedModuleIds = new Set<string>();

  return {
    name: "@patchwork/service-worker",
    enforce: "pre",
    async buildStart() {
      // Host service worker
      const resolved = await this.resolve(entrySpecifier);
      externalizedModuleIds.add(resolved!.id);
      this.emitFile({
        type: "chunk",
        id: resolved!.id,
        fileName: "service-worker.js",
      });

      // Isolated service worker (for cross-origin tool iframes)
      const isolatedSwResolved = await this.resolve(isolatedSwSpecifier);
      externalizedModuleIds.add(isolatedSwResolved!.id);
      this.emitFile({
        type: "chunk",
        id: isolatedSwResolved!.id,
        fileName: "isolated-service-worker.js",
      });

      // sw-resolve is imported by both SWs — its bare imports also need externalizing
      const swResolve = await this.resolve(
        "@inkandswitch/patchwork-bootloader/sw-resolve"
      );
      if (swResolve) externalizedModuleIds.add(swResolve.id);

      // Isolated boot module (loaded via es-module-shims in the iframe)
      const isolatedBootResolved = await this.resolve(isolatedBootSpecifier);
      externalizedModuleIds.add(isolatedBootResolved!.id);
      this.emitFile({
        type: "chunk",
        id: isolatedBootResolved!.id,
        fileName: "isolated-boot.js",
        preserveSignature: "strict",
      });

      // rpc.ts is imported by isolated-boot — its bare imports need externalizing
      const rpcResolved = await this.resolve(
        "@inkandswitch/patchwork-bootloader/isolation/rpc"
      );
      if (rpcResolved) externalizedModuleIds.add(rpcResolved.id);

      // Bootstrap HTML for isolated iframes
      this.emitFile({
        type: "asset",
        fileName: "shuttle.html",
        source: getIsolatedShuttleHtml(),
      });
      this.emitFile({
        type: "asset",
        fileName: "app.html",
        source: getIsolatedAppHtml(),
      });
    },
    resolveId(source, importer) {
      if (importer && externalizedModuleIds.has(importer) && source in builtins) {
        return { id: builtins[source], external: true };
      }
    },
  };
}
