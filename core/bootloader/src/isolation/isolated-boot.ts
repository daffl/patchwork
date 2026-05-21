/**
 * Boot sequence for isolated tool iframes.
 *
 * This module is loaded via es-module-shims after the service worker and fetch
 * proxy are already set up. It handles: import map configuration, module
 * loading, WASM initialization, Repo creation, tool rendering, and RPC.
 *
 * The HTML shell (isolated-bootstrap-html.ts) handles the earlier steps:
 * SW registration, parent handshake, fetch proxy setup, and es-module-shims
 * loading — then calls boot() from this module.
 */

import { IframeApi } from "./rpc.js";

const log = (...args: any[]) => console.log("[isolated-boot]", ...args);

// ── Types ───────────────────────────────────────────────────────────────

export interface BootParams {
  docUrl: string;
  toolId: string;
  toolImportUrl?: string;
  importMap: any;
  repoPort: MessagePort;
  rpcPort: MessagePort;
}

// ── Import map resolution ───────────────────────────────────────────────

function resolveImportMap(importMap: any): any {
  const selfOrigin = self.location.origin;
  const resolved: any = { imports: {}, scopes: {} };
  if (importMap.imports) {
    for (const [key, value] of Object.entries(importMap.imports)) {
      try {
        resolved.imports[key] = new URL(value as string, selfOrigin).href;
      } catch {
        resolved.imports[key] = value;
      }
    }
  }
  if (importMap.scopes) {
    for (const [scopeKey, scopeMap] of Object.entries(importMap.scopes)) {
      let resolvedScopeKey: string;
      try {
        resolvedScopeKey = new URL(scopeKey, selfOrigin).href;
      } catch {
        resolvedScopeKey = scopeKey;
      }
      resolved.scopes[resolvedScopeKey] = {};
      for (const [key, value] of Object.entries(scopeMap as any)) {
        try {
          resolved.scopes[resolvedScopeKey][key] = new URL(
            value as string,
            selfOrigin
          ).href;
        } catch {
          resolved.scopes[resolvedScopeKey][key] = value;
        }
      }
    }
  }
  return resolved;
}

// ── Boot ────────────────────────────────────────────────────────────────

export async function boot(params: BootParams): Promise<void> {
  const { docUrl, toolId, toolImportUrl, importMap, repoPort, rpcPort } =
    params;

  // 1. Configure import map
  const importShim = (self as any).importShim;
  const resolved = resolveImportMap(importMap);
  importShim.addImportMap(resolved);
  log("importmap configured");

  // 2. Load modules via importShim
  const [automerge, amRepo, network, storage, subduction, elements, filesystem, plugins] =
    await Promise.all([
      importShim("@automerge/automerge/slim"),
      importShim("@automerge/automerge-repo/slim"),
      importShim("@automerge/automerge-repo-network-messagechannel"),
      importShim("@automerge/automerge-repo-storage-indexeddb"),
      importShim("@automerge/automerge-subduction/slim"),
      importShim("@inkandswitch/patchwork-elements"),
      importShim("@inkandswitch/patchwork-filesystem"),
      importShim("@inkandswitch/patchwork-plugins"),
    ]);
  log("modules loaded");

  // 3. Initialize WASM — subduction first, then automerge (order matters)
  const [wasmBuf, subductionWasmBuf] = await Promise.all([
    fetch("/automerge.wasm").then((r) => r.arrayBuffer()),
    fetch("/subduction.wasm").then((r) => r.arrayBuffer()),
  ]);
  subduction.initSync(new Uint8Array(subductionWasmBuf));
  await automerge.initializeWasm(new Uint8Array(wasmBuf));
  log("wasm initialized");

  // 4. Create Repo
  const repo = new amRepo.Repo({
    storage: new storage.IndexedDBStorageAdapter(),
    peerId: `isolated-${toolId}-${crypto.randomUUID().slice(0, 8)}`,
    async sharePolicy() {
      return true;
    },
  });

  // Connect to host's filtered bridge
  repo.networkSubsystem.addNetworkAdapter(
    new network.MessageChannelNetworkAdapter(repoPort)
  );

  // Connect to isolated SW for automerge URL resolution
  const swChannel = new MessageChannel();
  navigator.serviceWorker.controller!.postMessage(
    { type: "port", id: Date.now() },
    [swChannel.port2]
  );
  repo.networkSubsystem.addNetworkAdapter(
    new network.MessageChannelNetworkAdapter(swChannel.port1)
  );
  log("repo connected");

  // 5. Register patchwork-view custom element
  elements.registerPatchworkViewElement({ repo });

  // 6. Load tool module
  if (toolImportUrl) {
    const mod = await filesystem.importModuleFromFolderDocUrl(toolImportUrl);
    if (Array.isArray(mod.plugins)) {
      log(
        `registering ${mod.plugins.length} plugin(s) from tool module`
      );
      plugins.registerPlugins(mod.plugins, toolImportUrl);
    }
  }
  log("tool loaded");

  // 7. Render
  const rootElement = document.getElementById("root")!;
  rootElement.setAttribute("doc-url", docUrl);
  rootElement.setAttribute("tool-id", toolId);

  // 8. Establish RPC with host
  const capnweb = await importShim("capnweb");

  const iframeApi = new IframeApi((navDocUrl: string, navToolId: string) => {
    log("navigate", { docUrl: navDocUrl, toolId: navToolId });
    rootElement.setAttribute("doc-url", navDocUrl);
    rootElement.setAttribute("tool-id", navToolId);
  });

  const hostStub = capnweb.newMessagePortRpcSession(rpcPort, iframeApi);
  log("RPC established");

  // 9. Forward events to host
  rootElement.addEventListener("patchwork:open-document", (event: Event) => {
    const detail = (event as CustomEvent).detail;
    hostStub.openDocument(detail.url, detail.toolId, detail.title, detail.type);
  });

  rootElement.addEventListener("patchwork:mounted", (event: Event) => {
    const detail = (event as CustomEvent).detail;
    hostStub.mounted(detail.url, detail.toolId);
  });

  log("boot complete");
}
