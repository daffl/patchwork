/**
 * DEV ONLY — Minimal HTTP server for isolated tool iframes.
 *
 * Launches one server per tool port. Each server serves a sterile isolated
 * origin surface:
 * - GET /shuttle.html → trusted bootstrap shell with CSP
 * - GET /app.html → runtime shell with CSP
 * - GET /isolated-service-worker.js → compiled isolated SW (imports rewritten)
 * - GET /sw-resolve.js → shared SW resolve module (imports rewritten)
 * - GET /isolated-boot.js, /es-module-shims.js, /packages/*, *.wasm → proxied
 *   from the host origin
 * - everything else → 404
 *
 * Usage:
 *   node scripts/dev-isolated-server.ts --host-origin http://localhost:5173 --ports 5180,5181,5182
 */

import { createServer, type IncomingMessage, type Server } from "http";
import { readFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import {
  APP_CSP,
  getIsolatedAppHtml,
  getIsolatedShuttleHtml,
  ISOLATED_APP_PATH,
  ISOLATED_SHUTTLE_PATH,
  SHUTTLE_CSP,
} from "../core/bootloader/src/isolation/isolated-bootstrap-html.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_HOST_ORIGIN = "http://localhost:5173";
const DEFAULT_PORTS = [5180, 5181, 5182, 5183, 5184, 5185];
const BOOTLOADER_DIST = resolve(__dirname, "../core/bootloader/dist");

const ISOLATED_SW_PATH = "/isolated-service-worker.js";
const SW_RESOLVE_PATH = "/sw-resolve.js";
const ISOLATED_BOOT_PATH = "/isolated-boot.js";
const ES_MODULE_SHIMS_PATH = "/es-module-shims.js";
const WASM_PATHS = new Set(["/automerge.wasm", "/subduction.wasm"]);

const STERILE_EXACT_PATHS = new Set([
  ISOLATED_SHUTTLE_PATH,
  ISOLATED_APP_PATH,
  ISOLATED_SW_PATH,
  SW_RESOLVE_PATH,
  ISOLATED_BOOT_PATH,
  ES_MODULE_SHIMS_PATH,
  ...WASM_PATHS,
]);

type ServerAssets = {
  shuttleHtml: string;
  appHtml: string;
  swCode: string;
  swResolveCode: string;
};

type CreateHandlerOptions = {
  hostOrigin: string;
  assets?: ServerAssets;
};

function getArg(name: string): string | undefined {
  const args = process.argv.slice(2);
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 ? args[idx + 1] : undefined;
}

export function parsePorts(portsStr?: string): number[] {
  return (portsStr ?? DEFAULT_PORTS.join(","))
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value) && value > 0);
}

export function rewriteImports(code: string, hostOrigin: string): string {
  return code.replace(
    /from\s+["']([^./][^"']*)["']/g,
    (_match, specifier) => `from "${hostOrigin}/packages/${specifier}.js"`
  );
}

function loadAndRewrite(relPath: string, hostOrigin: string): string {
  const fullPath = resolve(BOOTLOADER_DIST, relPath);
  try {
    const code = readFileSync(fullPath, "utf-8");
    return rewriteImports(code, hostOrigin);
  } catch {
    console.error(`Could not read ${fullPath}. Did you build the bootloader?`);
    process.exit(1);
  }
}

export function loadServerAssets(hostOrigin: string): ServerAssets {
  let swCode = loadAndRewrite("isolation/isolated-service-worker.js", hostOrigin);
  swCode = swCode.replace(
    /from\s+["']\.\.\/sw-resolve\.js["']/g,
    `from "${SW_RESOLVE_PATH}"`
  );

  return {
    shuttleHtml: getIsolatedShuttleHtml(),
    appHtml: getIsolatedAppHtml(),
    swCode,
    swResolveCode: loadAndRewrite("sw-resolve.js", hostOrigin),
  };
}

export function isSterileIsolatedPath(pathname: string): boolean {
  return pathname.startsWith("/packages/") || STERILE_EXACT_PATHS.has(pathname);
}

function getBaseSecurityHeaders(): Record<string, string> {
  return {
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "credentialless",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Access-Control-Allow-Origin": "*",
  };
}

async function proxyToHost(
  res: {
    writeHead(statusCode: number, headers: Record<string, string>): void;
    end(body?: string | Buffer): void;
  },
  hostOrigin: string,
  path: string
) {
  try {
    const upstream = await fetch(`${hostOrigin}${path}`);
    res.writeHead(upstream.status, {
      ...getBaseSecurityHeaders(),
      "content-type":
        upstream.headers.get("content-type") || "application/octet-stream",
    });
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (err) {
    res.writeHead(502, getBaseSecurityHeaders());
    res.end(`Proxy error: ${err}`);
  }
}

export function createIsolatedRequestHandler(options: CreateHandlerOptions) {
  const assets = options.assets ?? loadServerAssets(options.hostOrigin);

  return async function handleRequest(
    req: IncomingMessage,
    res: {
      writeHead(statusCode: number, headers: Record<string, string>): void;
      end(body?: string | Buffer): void;
    }
  ) {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const pathname = url.pathname;

    if (pathname === ISOLATED_SW_PATH) {
      res.writeHead(200, {
        ...getBaseSecurityHeaders(),
        "content-type": "application/javascript",
        "service-worker-allowed": "/",
      });
      res.end(assets.swCode);
      return;
    }

    if (pathname === SW_RESOLVE_PATH) {
      res.writeHead(200, {
        ...getBaseSecurityHeaders(),
        "content-type": "application/javascript",
      });
      res.end(assets.swResolveCode);
      return;
    }

    if (pathname === ISOLATED_SHUTTLE_PATH) {
      res.writeHead(200, {
        ...getBaseSecurityHeaders(),
        "content-type": "text/html",
        "Content-Security-Policy": SHUTTLE_CSP,
      });
      res.end(assets.shuttleHtml);
      return;
    }

    if (pathname === ISOLATED_APP_PATH) {
      res.writeHead(200, {
        ...getBaseSecurityHeaders(),
        "content-type": "text/html",
        "Content-Security-Policy": APP_CSP,
      });
      res.end(assets.appHtml);
      return;
    }

    if (
      pathname === ISOLATED_BOOT_PATH ||
      pathname === ES_MODULE_SHIMS_PATH ||
      pathname.startsWith("/packages/") ||
      WASM_PATHS.has(pathname)
    ) {
      await proxyToHost(res, options.hostOrigin, pathname + url.search);
      return;
    }

    res.writeHead(404, {
      ...getBaseSecurityHeaders(),
      "content-type": "text/plain; charset=utf-8",
    });
    res.end("Not found");
  };
}

export function startIsolatedDevServers(options?: {
  hostOrigin?: string;
  ports?: number[];
}): Server[] {
  const hostOrigin = options?.hostOrigin ?? DEFAULT_HOST_ORIGIN;
  const ports = options?.ports ?? DEFAULT_PORTS;
  const handler = createIsolatedRequestHandler({ hostOrigin });

  return ports.map((port) =>
    createServer((req, res) => {
      void handler(req, res);
    }).listen(port, () => {
      console.log(
        `Isolated dev server on http://localhost:${port} → ${hostOrigin}`
      );
    })
  );
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  startIsolatedDevServers({
    hostOrigin: getArg("host-origin") ?? DEFAULT_HOST_ORIGIN,
    ports: parsePorts(getArg("ports")),
  });
}
