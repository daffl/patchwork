/**
 * DEV ONLY — Minimal HTTP server for isolated tool iframes.
 *
 * Launches one server per tool port. Each server serves:
 * - GET /isolated-service-worker.js → the compiled isolated SW (with imports rewritten)
 * - GET /sw-resolve.js → the shared SW resolve module (with imports rewritten)
 * - GET /isolated.html (or /) → bootstrap HTML (SW registration + inline boot sequence)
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
import { getIsolatedBootstrapHtml } from "../core/bootloader/dist/isolation/isolated-bootstrap-html.js";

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
    (_match, specifier) => {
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

const bootstrapHtml = getIsolatedBootstrapHtml();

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
  if (url.pathname === "/isolated-service-worker.js") {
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
  if (url.pathname === "/isolated.html" || url.pathname === "/" || url.pathname === "") {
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
