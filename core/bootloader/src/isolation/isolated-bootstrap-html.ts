/**
 * Bootstrap HTML served on every isolated tool subdomain.
 *
 * This is a minimal shell. It handles: SW registration, parent handshake,
 * fetch proxy setup, and es-module-shims loading. The actual boot logic
 * lives in isolated-boot.ts, loaded as a module via es-module-shims.
 */
export function getIsolatedBootstrapHtml(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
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

  // 5. Load es-module-shims, then boot
  self.esmsInitOptions = { shimMode: true };
  await import('/es-module-shims.js');
  const { boot } = await self.importShim('/isolated-boot.js');
  await boot({
    docUrl: initData.docUrl,
    toolId: initData.toolId,
    toolImportUrl: initData.toolImportUrl,
    importMap: initData.importMap,
    repoPort,
    rpcPort,
  });
</script>
</body>
</html>`;
}
