/**
 * Bootstrap HTML served on every isolated tool subdomain.
 *
 * The page is identical for all tools — tool-specific configuration (docUrl,
 * toolId, importMap, etc.) arrives via postMessage from the parent frame.
 */
export function getIsolatedBootstrapHtml(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self' blob: data:; script-src 'self' blob: data: 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' blob: data: 'unsafe-inline'; object-src 'none'; base-uri 'none';">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; overflow: hidden; }
  patchwork-view { display: block; width: 100%; height: 100%; }
</style>
</head>
<body>
<patchwork-view id="root"></patchwork-view>
<script type="module">
  const log = (...args) => console.log('[isolated-boot]', ...args);

  // 1. Register the isolated service worker
  const reg = await navigator.serviceWorker.register('/isolated-service-worker.js', { type: 'module' });
  const sw = reg.installing || reg.waiting || reg.active;
  if (sw && sw.state !== 'activated') {
    await new Promise(resolve => {
      sw.addEventListener('statechange', () => {
        if (sw.state === 'activated') resolve();
      });
    });
  }
  log('service worker ready');

  // 2. Signal readiness to parent
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'isolated-patchwork-ready' }, '*');
  }
  log('ready, waiting for init...');

  // 3. Wait for init message from parent
  const { repoPort, rpcPort, fetchProxyPort, initData } = await new Promise(resolve => {
    window.addEventListener('message', function handler(event) {
      if (event.data?.type !== 'isolated-patchwork-init') return;
      window.removeEventListener('message', handler);
      resolve({
        repoPort: event.ports[0],
        rpcPort: event.ports[1],
        fetchProxyPort: event.ports[2],
        initData: event.data,
      });
    });
  });
  log('received init', { docUrl: initData.docUrl, toolId: initData.toolId });

  // 4. Forward the fetch proxy port to the isolated SW and wait for ack
  //    so the SW can proxy all external fetches through the host.
  navigator.serviceWorker.controller?.postMessage(
    { type: 'fetch-proxy' },
    [fetchProxyPort]
  );
  await new Promise(resolve => {
    navigator.serviceWorker.addEventListener('message', function handler(event) {
      if (event.data?.type !== 'fetch-proxy-ready') return;
      navigator.serviceWorker.removeEventListener('message', handler);
      resolve();
    });
  });
  log('fetch proxy connected');

  // 5. Set up import map via es-module-shims (self-hosted, loaded same-origin
  //    so CSP 'self' allows it — the SW proxies it to the host).
  // Force shim mode — in a page context es-module-shims defaults to polyfill
  // mode which disables addImportMap(). Shim mode is required.
  self.esmsInitOptions = { shimMode: true };
  await import('/es-module-shims.js');

  // Resolve import map paths against the iframe's own origin so they become
  // same-origin absolute URLs. The SW intercepts these and proxies them to the host.
  const selfOrigin = self.location.origin;
  const resolved = { imports: {}, scopes: {} };
  if (initData.importMap.imports) {
    for (const [key, value] of Object.entries(initData.importMap.imports)) {
      try { resolved.imports[key] = new URL(value, selfOrigin).href; }
      catch { resolved.imports[key] = value; }
    }
  }
  if (initData.importMap.scopes) {
    for (const [scopeKey, scopeMap] of Object.entries(initData.importMap.scopes)) {
      let rk;
      try { rk = new URL(scopeKey, selfOrigin).href; } catch { rk = scopeKey; }
      resolved.scopes[rk] = {};
      for (const [k, v] of Object.entries(scopeMap)) {
        try { resolved.scopes[rk][k] = new URL(v, selfOrigin).href; }
        catch { resolved.scopes[rk][k] = v; }
      }
    }
  }
  self.importShim.addImportMap(resolved);
  log('importmap configured');

  // 6. Import modules via importShim
  const [automerge, amRepo, network, storage, subduction, elements, filesystem, plugins] =
    await Promise.all([
      self.importShim('@automerge/automerge/slim'),
      self.importShim('@automerge/automerge-repo/slim'),
      self.importShim('@automerge/automerge-repo-network-messagechannel'),
      self.importShim('@automerge/automerge-repo-storage-indexeddb'),
      self.importShim('@automerge/automerge-subduction/slim'),
      self.importShim('@inkandswitch/patchwork-elements'),
      self.importShim('@inkandswitch/patchwork-filesystem'),
      self.importShim('@inkandswitch/patchwork-plugins'),
    ]);
  log('modules loaded');

  // 7. Initialize WASM — subduction first, then automerge (order matters)
  const [wasmBuf, subductionWasmBuf] = await Promise.all([
    fetch('/automerge.wasm').then(r => r.arrayBuffer()),
    fetch('/subduction.wasm').then(r => r.arrayBuffer()),
  ]);
  subduction.initSync(new Uint8Array(subductionWasmBuf));
  await automerge.initializeWasm(new Uint8Array(wasmBuf));
  log('wasm initialized');

  // 8. Create Repo
  const repo = new amRepo.Repo({
    storage: new storage.IndexedDBStorageAdapter(),
    peerId: 'isolated-' + initData.toolId + '-' + crypto.randomUUID().slice(0, 8),
    async sharePolicy() { return true; },
  });

  // Connect to host's filtered bridge
  repo.networkSubsystem.addNetworkAdapter(
    new network.MessageChannelNetworkAdapter(repoPort)
  );

  // Connect to isolated SW for automerge URL resolution
  const swChannel = new MessageChannel();
  navigator.serviceWorker.controller.postMessage(
    { type: 'port', id: Date.now() },
    [swChannel.port2]
  );
  repo.networkSubsystem.addNetworkAdapter(
    new network.MessageChannelNetworkAdapter(swChannel.port1)
  );
  log('repo connected');

  // 9. Register patchwork-view
  elements.registerPatchworkViewElement({ repo });

  // 10. Load the single tool module
  if (initData.toolImportUrl) {
    const mod = await filesystem.importModuleFromFolderDocUrl(initData.toolImportUrl);
    if (Array.isArray(mod.plugins)) {
      log('registering ' + mod.plugins.length + ' plugin(s) from tool module');
      plugins.registerPlugins(mod.plugins, initData.toolImportUrl);
    }
  }
  log('tool loaded');

  // 11. Render
  const rootElement = document.getElementById('root');
  rootElement.setAttribute('doc-url', initData.docUrl);
  rootElement.setAttribute('tool-id', initData.toolId);

  // 12. RPC — inline the IframeApi (avoids needing a subpath importmap entry)
  const capnweb = await self.importShim('capnweb');

  // IframeApi: exposed to the host, has a navigate() method
  const iframeApi = Object.assign(Object.create(capnweb.RpcTarget.prototype), {
    navigate(docUrl, toolId) {
      log('navigate', { docUrl, toolId });
      rootElement.setAttribute('doc-url', docUrl);
      rootElement.setAttribute('tool-id', toolId);
    },
  });
  const hostStub = capnweb.newMessagePortRpcSession(rpcPort, iframeApi);

  // 13. Forward events
  rootElement.addEventListener('patchwork:open-document', (event) => {
    const d = event.detail;
    hostStub.openDocument(d.url, d.toolId, d.title, d.type);
  });
  rootElement.addEventListener('patchwork:mounted', (event) => {
    const d = event.detail;
    hostStub.mounted(d.url, d.toolId);
  });

  log('boot complete');
</script>
</body>
</html>`;
}
