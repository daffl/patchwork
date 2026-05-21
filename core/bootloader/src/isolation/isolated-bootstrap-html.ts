/**
 * Bootstrap HTML served on every isolated tool subdomain.
 *
 * The bootstrap is split into two pages:
 * - shuttle.html: trusted shell with header-delivered CSP that registers the
 *   isolated service worker, receives the host ports, and creates the app iframe
 * - app.html: runtime shell that loads es-module-shims and isolated-boot.ts
 */

export const ISOLATED_SHUTTLE_PATH = "/shuttle.html";
export const ISOLATED_APP_PATH = "/app.html";

export const SHUTTLE_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self'; frame-src 'self'; child-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'";

export const APP_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self'; frame-src 'self'; child-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'";

export function getIsolatedShuttleHtml(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; overflow: hidden; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
</style>
</head>
<body>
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
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise(resolve => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
    });
  }
  log('service worker ready and controlling page');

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

  // 5. Create the inner app iframe once the SW can mediate all fetches.
  const appFrame = document.createElement('iframe');
  appFrame.src = '${ISOLATED_APP_PATH}';
  document.body.appendChild(appFrame);
  await new Promise(resolve => {
    appFrame.addEventListener('load', resolve, { once: true });
  });

  appFrame.contentWindow.postMessage(
    {
      type: 'isolated-patchwork-init',
      docUrl: initData.docUrl,
      toolId: initData.toolId,
      toolImportUrl: initData.toolImportUrl,
      importMap: initData.importMap,
    },
    self.location.origin,
    [repoPort, rpcPort]
  );
  log('app iframe initialized');
</script>
</body>
</html>`;
}

export function getIsolatedAppHtml(): string {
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
  const init = await new Promise(resolve => {
    window.addEventListener('message', function handler(event) {
      if (event.origin !== self.location.origin) return;
      if (event.data?.type !== 'isolated-patchwork-init') return;
      window.removeEventListener('message', handler);
      resolve({
        repoPort: event.ports[0],
        rpcPort: event.ports[1],
        initData: event.data,
      });
    });
  });

  self.esmsInitOptions = { shimMode: true };
  await import('/es-module-shims.js');
  const { boot } = await self.importShim('/isolated-boot.js');
  await boot({
    docUrl: init.initData.docUrl,
    toolId: init.initData.toolId,
    toolImportUrl: init.initData.toolImportUrl,
    importMap: init.initData.importMap,
    repoPort: init.repoPort,
    rpcPort: init.rpcPort,
  });
</script>
</body>
</html>`;
}
