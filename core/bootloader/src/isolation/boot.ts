/**
 * Boot sequence for isolated tool iframes.
 *
 * This function runs inside the isolated iframe on a tool-specific origin.
 * It handles: SW registration, parent handshake, importmap setup via
 * es-module-shims, Repo creation, module loading, tool rendering, and RPC.
 *
 * The importmap pattern is reused from patchwork-base/tasks/src/webworker-lib.ts.
 */

import setupServiceWorker from "../setup.js";

const log = (...args: any[]) => console.log("[isolated-boot]", ...args);

// ── Import map handling ─────────────────────────────────────────────────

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

async function setUpImportMap(importMap: any) {
  log("loading es-module-shims...");
  // @ts-ignore — runtime path resolved by the SW fetch proxy
  await import("/es-module-shims.js");
  log("es-module-shims loaded");

  // Resolve import map paths against the iframe's own origin so they become
  // same-origin absolute URLs. The SW intercepts these and proxies them to the host.
  const resolved = resolveImportMap(importMap);
  log("resolved importmap", Object.keys(resolved.imports || {}));
  (self as any).importShim.addImportMap(resolved);
}

// ── Init message types ──────────────────────────────────────────────────

interface IsolatedInitMessage {
  type: "isolated-patchwork-init";
  docUrl: string;
  toolId: string;
  moduleUrls: Record<string, string>;
  importMap: any;
}

// ── Boot sequence ───────────────────────────────────────────────────────

export async function bootIsolatedPatchworkSite(): Promise<void> {
  // 1. Register the isolated service worker
  const sw = await setupServiceWorker();
  if (!sw) throw new Error("Failed to set up isolated service worker");
  log("service worker ready");

  // 2. Signal readiness to parent
  if (window.parent !== window) {
    window.parent.postMessage({ type: "isolated-patchwork-ready" }, "*");
  }
  log("ready, waiting for init...");

  // 3. Wait for init message from parent
  const { repoPort, rpcPort, fetchProxyPort, initData } = await new Promise<{
    repoPort: MessagePort;
    rpcPort: MessagePort;
    fetchProxyPort: MessagePort;
    initData: IsolatedInitMessage;
  }>((resolve) => {
    window.addEventListener("message", function handler(event) {
      if (event.data?.type !== "isolated-patchwork-init") return;
      window.removeEventListener("message", handler);
      const [repoPort, rpcPort, fetchProxyPort] = event.ports;
      resolve({ repoPort, rpcPort, fetchProxyPort, initData: event.data });
    });
  });

  log("received init", {
    docUrl: initData.docUrl,
    toolId: initData.toolId,
  });

  // 4. Forward the fetch proxy port to the isolated SW and wait for ack
  //    so the SW can proxy all external fetches through the host.
  navigator.serviceWorker.controller?.postMessage(
    { type: "fetch-proxy" },
    [fetchProxyPort]
  );
  await new Promise<void>((resolve) => {
    navigator.serviceWorker.addEventListener(
      "message",
      function handler(event) {
        if (event.data?.type !== "fetch-proxy-ready") return;
        navigator.serviceWorker.removeEventListener("message", handler);
        resolve();
      }
    );
  });
  log("fetch proxy connected");

  // 5. Set up import map via es-module-shims (self-hosted, same-origin)
  await setUpImportMap(initData.importMap);

  // 6. Import modules via importShim (respects the importmap)
  const importShim = (self as any).importShim;

  const [automerge, amRepo, network, storage, elements, filesystem, plugins] =
    await Promise.all([
      importShim("@automerge/automerge/slim"),
      importShim("@automerge/automerge-repo/slim"),
      importShim("@automerge/automerge-repo-network-messagechannel"),
      importShim("@automerge/automerge-repo-storage-indexeddb"),
      importShim("@inkandswitch/patchwork-elements"),
      importShim("@inkandswitch/patchwork-filesystem"),
      importShim("@inkandswitch/patchwork-plugins"),
    ]);

  // 7. Initialize WASM
  const automergeWasm = await fetch("/automerge.wasm").then((r) =>
    r.arrayBuffer()
  );
  await automerge.initializeWasm(new Uint8Array(automergeWasm));
  log("wasm initialized");

  // 8. Create Repo with IndexedDB + host bridge + isolated SW
  const repo = new amRepo.Repo({
    storage: new storage.IndexedDBStorageAdapter(),
    peerId: `isolated-${initData.toolId}-${crypto.randomUUID().slice(0, 8)}`,
    async sharePolicy() {
      return true;
    },
  });

  // Connect to the host's filtered bridge
  const hostAdapter = new network.MessageChannelNetworkAdapter(repoPort);
  repo.networkSubsystem.addNetworkAdapter(hostAdapter);

  // Connect to the isolated service worker
  await sw.subscribeToRepoChannel(async (port: MessagePort) => {
    const swAdapter = new network.MessageChannelNetworkAdapter(port);
    repo.networkSubsystem.addNetworkAdapter(swAdapter);
    await swAdapter.whenReady();
  });
  log("repo connected");

  // 9. Register patchwork-view custom element
  elements.registerPatchworkViewElement({ repo });
  log("patchwork-view registered");

  // 10. Load tool modules via ModuleWatcher
  const moduleUrls = initData.moduleUrls;

  function onModuleLoaded(name: string, mod: any) {
    if (Array.isArray(mod.plugins)) {
      log(
        `registering ${mod.plugins.length} plugin(s) from ${name.slice(0, 30)}...`
      );
      plugins.registerPlugins(mod.plugins, name);
    }
  }

  const moduleWatcher = new filesystem.ModuleWatcher(
    repo,
    moduleUrls,
    onModuleLoaded,
    plugins.unregisterPlugins
  );
  await moduleWatcher.doneLoading;
  log("modules loaded");

  // 11. Render the tool
  const rootElement = document.getElementById("root")!;
  rootElement.setAttribute("doc-url", initData.docUrl);
  rootElement.setAttribute("tool-id", initData.toolId);
  log("rendering", { docUrl: initData.docUrl, toolId: initData.toolId });

  // 12. Establish RPC with host
  const capnweb = await importShim("capnweb");
  const rpcModule = await importShim(
    "@inkandswitch/patchwork-bootloader/isolation/rpc"
  );

  const iframeApi = new rpcModule.IframeApi((docUrl: string, toolId: string) => {
    log("navigate", { docUrl, toolId });
    rootElement.setAttribute("doc-url", docUrl);
    rootElement.setAttribute("tool-id", toolId);
  });

  const hostStub = capnweb.newMessagePortRpcSession(rpcPort, iframeApi);
  log("RPC established");

  // 13. Forward events to host
  rootElement.addEventListener("patchwork:open-document", (event: Event) => {
    const detail = (event as CustomEvent).detail;
    hostStub.openDocument(
      detail.url,
      detail.toolId,
      detail.title,
      detail.type
    );
  });

  rootElement.addEventListener("patchwork:mounted", (event: Event) => {
    const detail = (event as CustomEvent).detail;
    hostStub.mounted(detail.url, detail.toolId);
  });

  log("boot complete");
}
