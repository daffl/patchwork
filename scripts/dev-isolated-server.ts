/**
 * DEV ONLY — Minimal HTTP server for isolated tool iframes.
 *
 * Launches one server per tool port. Each server serves:
 * - GET /service-worker.js → the compiled isolated SW (with imports rewritten)
 * - GET /sw-resolve.js → the shared SW resolve module (with imports rewritten)
 * - GET / → bootstrap HTML (SW registration + inline boot sequence)
 * - GET /packages/* → proxied to the host origin
 * - GET /*.wasm → proxied to the host origin
 *
 * Usage:
 *   node scripts/dev-isolated-server.ts --host-origin http://localhost:5173 --ports 5180,5181,5182
 */

import { createServer, type IncomingMessage, type ServerResponse } from "http";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Parse CLI args
const args = process.argv.slice(2);
function getArg(name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 ? args[idx + 1] : undefined;
}

const hostOrigin = getArg("host-origin") ?? "http://localhost:5173";
const portsStr = getArg("ports") ?? "5180,5181,5182,5183,5184,5185";
const ports = portsStr.split(",").map(Number);

// ── Load and rewrite SW modules ─────────────────────────────────────────
// The tsc-compiled SW uses bare specifiers (e.g., "@automerge/automerge/slim")
// which don't work in a browser without an importmap. The host's vite build
// resolves these to /packages/... URLs, but we're serving raw dist output.
// Rewrite all bare specifiers to absolute host-origin URLs.

const bootloaderDist = resolve(__dirname, "../core/bootloader/dist");

function rewriteImports(code: string): string {
  // Rewrite bare specifiers to absolute host-origin /packages/ URLs
  // Match: from "bare-specifier" or from 'bare-specifier'
  return code.replace(
    /from\s+["']([^./][^"']*)["']/g,
    (match, specifier) => {
      return `from "${hostOrigin}/packages/${specifier}.js"`;
    }
  );
}

function loadAndRewrite(relPath: string): string {
  const fullPath = resolve(bootloaderDist, relPath);
  try {
    const code = readFileSync(fullPath, "utf-8");
    return rewriteImports(code);
  } catch {
    console.error(`Could not read ${fullPath}. Did you build the bootloader?`);
    process.exit(1);
  }
}

// Load the isolated SW — rewrite bare imports and fix the relative sw-resolve import
let swCode = loadAndRewrite("isolation/isolated-service-worker.js");
// The SW imports ../sw-resolve.js — rewrite to /sw-resolve.js (served by this server)
swCode = swCode.replace(
  /from\s+["']\.\.\/sw-resolve\.js["']/g,
  `from "/sw-resolve.js"`
);

const swResolveCode = loadAndRewrite("sw-resolve.js");

// ── Headers ─────────────────────────────────────────────────────────────

const securityHeaders: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "Access-Control-Allow-Origin": "*",
};

// ── Bootstrap HTML ──────────────────────────────────────────────────────

const bootstrapHtml = `<!doctype html>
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
  const reg = await navigator.serviceWorker.register('/service-worker.js', { type: 'module' });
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
  const { repoPort, rpcPort, initData } = await new Promise(resolve => {
    window.addEventListener('message', function handler(event) {
      if (event.data?.type !== 'isolated-patchwork-init') return;
      window.removeEventListener('message', handler);
      resolve({
        repoPort: event.ports[0],
        rpcPort: event.ports[1],
        initData: event.data,
      });
    });
  });
  log('received init', { docUrl: initData.docUrl, toolId: initData.toolId });

  // 4. Set up import map via es-module-shims
  // Force shim mode — in a page context es-module-shims defaults to polyfill
  // mode which disables addImportMap(). Shim mode is required.
  self.esmsInitOptions = { shimMode: true };
  const shimUrl = 'https://ga.jspm.io/npm:es-module-shims@1.6.2/dist/es-module-shims.wasm.js';
  await import(shimUrl);

  const importMap = initData.importMap;
  const baseURI = initData.baseURI;
  const resolved = { imports: {}, scopes: {} };
  if (importMap.imports) {
    for (const [key, value] of Object.entries(importMap.imports)) {
      try { resolved.imports[key] = new URL(value, baseURI).href; }
      catch { resolved.imports[key] = value; }
    }
  }
  if (importMap.scopes) {
    for (const [scopeKey, scopeMap] of Object.entries(importMap.scopes)) {
      let rk;
      try { rk = new URL(scopeKey, baseURI).href; } catch { rk = scopeKey; }
      resolved.scopes[rk] = {};
      for (const [k, v] of Object.entries(scopeMap)) {
        try { resolved.scopes[rk][k] = new URL(v, baseURI).href; }
        catch { resolved.scopes[rk][k] = v; }
      }
    }
  }
  self.importShim.addImportMap(resolved);
  log('importmap configured');

  // 5. Import modules via importShim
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

  // 6. Initialize WASM — subduction first, then automerge (order matters)
  const [wasmBuf, subductionWasmBuf] = await Promise.all([
    fetch('/automerge.wasm').then(r => r.arrayBuffer()),
    fetch('/subduction.wasm').then(r => r.arrayBuffer()),
  ]);
  subduction.initSync(new Uint8Array(subductionWasmBuf));
  await automerge.initializeWasm(new Uint8Array(wasmBuf));
  log('wasm initialized');

  // 7. Send hostOrigin config to the isolated SW
  const hostOrigin = new URL(initData.baseURI).origin;
  navigator.serviceWorker.controller?.postMessage({
    type: 'isolated-config',
    hostOrigin,
  });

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

  // 10. Load tool modules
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

// ── Server ──────────────────────────────────────────────────────────────

async function proxyToHost(
  _req: IncomingMessage,
  res: ServerResponse,
  path: string
) {
  try {
    const targetUrl = `${hostOrigin}${path}`;
    const upstream = await fetch(targetUrl);
    res.writeHead(upstream.status, {
      ...securityHeaders,
      "content-type":
        upstream.headers.get("content-type") || "application/octet-stream",
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    res.end(body);
  } catch (err) {
    res.writeHead(502, securityHeaders);
    res.end(`Proxy error: ${err}`);
  }
}

function handleRequest(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  // Serve the isolated service worker (with rewritten imports)
  if (url.pathname === "/service-worker.js") {
    res.writeHead(200, {
      ...securityHeaders,
      "content-type": "application/javascript",
      "service-worker-allowed": "/",
    });
    res.end(swCode);
    return;
  }

  // Serve the shared sw-resolve module (with rewritten imports)
  if (url.pathname === "/sw-resolve.js") {
    res.writeHead(200, {
      ...securityHeaders,
      "content-type": "application/javascript",
    });
    res.end(swResolveCode);
    return;
  }

  // Serve the bootstrap HTML
  if (url.pathname === "/" || url.pathname === "") {
    res.writeHead(200, {
      ...securityHeaders,
      "content-type": "text/html",
    });
    res.end(bootstrapHtml);
    return;
  }

  // Proxy packages and wasm to host
  if (url.pathname.startsWith("/packages/") || url.pathname.endsWith(".wasm")) {
    proxyToHost(req, res, url.pathname + url.search);
    return;
  }

  // Everything else: 404
  res.writeHead(404, securityHeaders);
  res.end("Not found");
}

// Start servers
for (const port of ports) {
  createServer(handleRequest).listen(port, () => {
    console.log(
      `Isolated dev server on http://localhost:${port} → ${hostOrigin}`
    );
  });
}
