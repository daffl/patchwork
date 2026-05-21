/// <reference types="service-worker-types" />

/**
 * Minimal service worker for isolated tool iframes.
 *
 * Shares fetch interception logic with the full service worker via sw-resolve,
 * but drops subduction, WebSocket adapters, remote heads gossiping, and the
 * persistent logger. The isolated SW trusts the host-side filtered bridge for
 * document access control and accepts all peers.
 */

import { initializeWasm } from "@automerge/automerge/slim";
// eslint-disable-next-line
// @ts-ignore — initSync is a wasm-bindgen runtime helper not in the .d.ts
import { initSync as initSubductionSync } from "@automerge/automerge-subduction/slim";
import { Repo, type PeerId } from "@automerge/automerge-repo/slim";
import { IndexedDBStorageAdapter } from "@automerge/automerge-repo-storage-indexeddb";
import { MessageChannelNetworkAdapter } from "@automerge/automerge-repo-network-messagechannel";
import {
  resolveAutomergeUrl,
  tryParseSpecialUrl,
} from "../sw-resolve.js";

const workerInstanceId = crypto.randomUUID();
const RESOLVE_TIMEOUT_MS = 30_000;
const cacheableStatuses = [200, 203, 204, 206];

// Host origin for proxying assets (set via "isolated-config" message)
let hostOrigin: string | null = null;

// Allowlist of URLs that the iframe is permitted to fetch (set via "isolated-config")
let allowedUrls: Set<string> | null = null;

// es-module-shims is loaded before the config arrives; always allow it
const ALWAYS_ALLOWED_URLS = new Set([
  "https://ga.jspm.io/npm:es-module-shims@1.6.2/dist/es-module-shims.wasm.js",
]);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", () => clients.claim());

// ── Repo (lazy) ─────────────────────────────────────────────────────────

let repoPromise: Promise<Repo> | null = null;

function getRepo() {
  if (!repoPromise) {
    const p: Promise<Repo> = (async () => {
      const [amWasmBuf, sdnWasmBuf] = await Promise.all([
        fetch("/automerge.wasm?sw").then((r) => r.arrayBuffer()),
        fetch("/subduction.wasm").then((r) => r.arrayBuffer()),
      ]);
      initSubductionSync(new Uint8Array(sdnWasmBuf));
      await initializeWasm(new Uint8Array(amWasmBuf));

      const repo = new Repo({
        storage: new IndexedDBStorageAdapter(),
        peerId: ("isolated-sw-" +
          (Math.random() * 10000).toString(36).slice(2)) as PeerId,
        async sharePolicy() {
          // Trust the host-side filtered bridge for access control.
          return true;
        },
      });

      (self as any).repo = repo;
      return repo;
    })();
    p.catch(() => {
      if (repoPromise === p) repoPromise = null;
    });
    repoPromise = p;
  }
  return repoPromise;
}

// ── MessagePort handling ────────────────────────────────────────────────

async function connectPort(port: MessagePort) {
  const repo = await getRepo();
  repo.networkSubsystem.addNetworkAdapter(
    new MessageChannelNetworkAdapter(port, { useWeakRef: true })
  );
}

self.addEventListener("message", (event) => {
  if (event.data.type === "ping") {
    const [pongPort] = event.ports;
    if (pongPort) {
      pongPort.postMessage({ type: "pong", workerInstanceId });
      pongPort.close();
    } else if (event.source) {
      (event.source as unknown as Client).postMessage({
        type: "pong",
        workerInstanceId,
      });
    }
  } else if (event.data.type === "isolated-config") {
    hostOrigin = event.data.hostOrigin;
    if (Array.isArray(event.data.allowedUrls)) {
      allowedUrls = new Set(event.data.allowedUrls);
    }
  } else if (event.data.type === "port") {
    const [port] = event.ports;
    const source = event.source as Client | null;
    const id = event.data.id;
    (event as unknown as FetchEvent).waitUntil(
      connectPort(port).then(
        () =>
          source?.postMessage({ type: "port-ready", id, workerInstanceId }),
        (err) => {
          console.error("connectPort failed", err);
          source?.postMessage({
            type: "port-failed",
            id,
            error: String(err),
            workerInstanceId,
          });
        }
      )
    );
  }
});

// ── Fetch handler ───────────────────────────────────────────────────────

self.addEventListener("fetch", (fetchEvent: FetchEvent) => {
  const request = fetchEvent.request;
  if (request.method !== "GET") return fetchEvent.respondWith(fetch(request));
  const url = new URL(request.url);

  const specialURL = tryParseSpecialUrl(url, self.location);

  fetchEvent.respondWith(
    (async () => {
      // For automerge URLs: check cache, then resolve from repo
      if (specialURL) {
        const cache = await caches.open("isolated");
        const match = await cache.match(request);
        if (match) {
          const headers = new Headers(match.headers);
          headers.set("cross-origin-embedder-policy", "credentialless");
          headers.set("cross-origin-resource-policy", "cross-origin");
          return new Response(match.body, { status: match.status, headers });
        }

        try {
          const repo = await getRepo();
          const response = await Promise.race([
            resolveAutomergeUrl(repo, specialURL, RESOLVE_TIMEOUT_MS),
            new Promise<never>((_, reject) =>
              setTimeout(
                () =>
                  reject(
                    new Error(
                      `resolve timeout after ${RESOLVE_TIMEOUT_MS}ms`
                    )
                  ),
                RESOLVE_TIMEOUT_MS
              )
            ),
          ]);

          if (response.status === 307) return response;

          if (cacheableStatuses.includes(response.status)) {
            await cache.put(request, response.clone());
          }

          return response;
        } catch (error) {
          const message =
            error instanceof Error
              ? `${error.message}\n\n${error.stack}`
              : String(error);
          console.error(
            `isolated-sw error resolving ${request.url}: ${message}`
          );
          return new Response(message, {
            status: 500,
            headers: { "content-type": "text/plain" },
          });
        }
      }

      // Proxy WASM files to the host origin
      if (hostOrigin && url.pathname.endsWith(".wasm")) {
        return fetch(`${hostOrigin}${url.pathname}${url.search}`);
      }

      // Same-origin requests (bootstrap assets like isolated.html, SW script) — allow
      if (url.origin === self.location.origin) {
        return fetch(request);
      }

      // Always-allowed URLs (e.g. es-module-shims loaded before config arrives)
      if (ALWAYS_ALLOWED_URLS.has(url.href)) {
        return fetch(request);
      }

      // If allowlist is configured, only permit listed URLs
      if (allowedUrls) {
        if (allowedUrls.has(url.href)) {
          return fetch(request);
        }
        // Check prefix match — import map URLs may resolve to directories
        // that load subpath modules (e.g. "/packages/foo.js" loads chunks)
        if (hostOrigin && url.href.startsWith(hostOrigin)) {
          return fetch(request);
        }
        console.warn(`[isolated-sw] blocked fetch: ${url.href}`);
        return new Response(
          `Blocked by isolated service worker: ${url.href} is not in the allowlist`,
          { status: 403, headers: { "content-type": "text/plain" } }
        );
      }

      // Allowlist not yet received — block by default
      console.warn(`[isolated-sw] blocked fetch (no allowlist configured): ${url.href}`);
      return new Response(
        `Blocked by isolated service worker: allowlist not yet configured`,
        { status: 403, headers: { "content-type": "text/plain" } }
      );
    })()
  );
});
