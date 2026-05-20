/// <reference types="service-worker-types" />

import { SwLogger } from "./sw-logger.js";

// Heavy imports — marked external by the service-worker vite plugin,
// resolved to /packages/... URLs at build time. The SW is registered with
// type:"module" so the browser fetches these as regular network requests.
// Uses /slim to avoid top-level await (disallowed in service workers).
// Wasm is fetched from /automerge.wasm (emitted by the vite plugin) instead
// of bundling the ~3MB base64 string.
import { initializeWasm } from "@automerge/automerge/slim";
// eslint-disable-next-line
// @ts-ignore — initSync is a wasm-bindgen runtime helper not in the .d.ts
import { initSync as initSubductionSync } from "@automerge/automerge-subduction/slim";
import { WebCryptoSigner } from "@automerge/automerge-subduction/slim";

import {
  Repo,
  type PeerId,
} from "@automerge/automerge-repo/slim";

import {
  resolveAutomergeUrl,
  tryParseSpecialUrl,
} from "./sw-resolve.js";

// Small adapters — bundled directly into the SW
import { IndexedDBStorageAdapter } from "@automerge/automerge-repo-storage-indexeddb";
import { MessageChannelNetworkAdapter } from "@automerge/automerge-repo-network-messagechannel";
import { WebSocketClientAdapter } from "@automerge/automerge-repo-network-websocket";

// TEMPORARY: enable debug npm module in SW context (no localStorage available)
let cachename = "default";
let debugging = false;
const workerInstanceId = crypto.randomUUID();

const SUBDUCTION_ENDPOINTS = ["wss://subduction.sync.inkandswitch.com"];
const RESOLVE_TIMEOUT_MS = 30_000;

// ── Persistent logger ───────────────────────────────────────────────────
// Initialized eagerly so it's available for the entire SW lifetime.
// Access from the SW inspector console via self.printLogs(), self.tailLogs(),
// self.exportLogs(), self.clearLogs().
const slog = SwLogger.open().then((logger) => {
  (self as any).slog = logger;

  (self as any).printLogs = async (n = 200) => {
    const entries = await logger.tail(n);
    for (const e of entries) {
      const prefix = `[${e.ts}] [${e.level}]`;
      if (e.data !== undefined) {
        console.log(prefix, e.msg, e.data);
      } else {
        console.log(prefix, e.msg);
      }
    }
    console.log(`--- ${entries.length} entries ---`);
  };

  (self as any).tailLogs = (n = 200) => logger.tail(n);
  (self as any).exportLogs = () => logger.exportAll();
  (self as any).clearLogs = () => logger.clear();

  logger.info("sw-logger initialized");
  return logger;
});

const cacheableStatuses = [200, 203, 204, 206];

function log(...args: any[]) {
  if (!debugging) return;
  console.log.call(
    console,
    `%cpatchwork:serviceworker%c\n`,
    `color: #00ffcc; font-weight: bold`,
    "color: inherit",
    ...args
  );
}

self.addEventListener("install", () => self.skipWaiting());

async function clearOldCaches() {
  const cacheWhitelist = [cachename];
  const cacheNames = await caches.keys();
  const deletePromises = cacheNames.map((cacheName) => {
    if (!cacheWhitelist.includes(cacheName)) {
      return caches.delete(cacheName);
    }
  });
  await Promise.all(deletePromises);
}

self.addEventListener("activate", async () => {
  await clearOldCaches();
  clients.claim();
});

let repoPromise: Promise<Repo> | null = null;

function getRepo() {
  if (!repoPromise) {
    const p: Promise<Repo> = (async () => {
      const logger = await slog;
      logger.info("getRepo: starting");

      logger.info("fetching wasm modules");
      const [amWasmBuf, sdnWasmBuf] = await Promise.all([
        fetch("/automerge.wasm?sw").then((r) => r.arrayBuffer()),
        fetch("/subduction.wasm").then((r) => r.arrayBuffer()),
      ]);
      initSubductionSync(new Uint8Array(sdnWasmBuf));
      await initializeWasm(new Uint8Array(amWasmBuf));
      logger.info("wasm initialized");

      const signer = await WebCryptoSigner.setup();

      const repo = new Repo({
        storage: new IndexedDBStorageAdapter(),
        signer,
        peerId: ("service-worker-" +
          (Math.random() * 10000).toString(36).slice(2)) as PeerId,
        async sharePolicy(peerId) {
          return peerId.includes("storage-server");
        },
        enableRemoteHeadsGossiping: true,
        subductionWebsocketEndpoints: SUBDUCTION_ENDPOINTS,
        //network: [new WebSocketClientAdapter("wss://sync3.automerge.org")],
      });

      (self as any).repo = repo;
      logger.info("repo constructed, waiting for network subsystem");

      // Don't block getRepo() on whenReady() — the network subsystem starts
      // with only the subduction adapter, and the MessageChannel adapter is
      // added later via connectPort (which awaits getRepo). Blocking here
      // would deadlock that path and starve the fetch handler.
      repo.networkSubsystem.whenReady().then(() => {
        logger.info("repo network subsystem ready");
      });

      return repo;
    })();
    // If construction fails (e.g. wasm fetch errors out because the SW was
    // terminated mid-flight), don't permanently cache the rejection — clear
    // the slot so the next caller can retry from scratch.
    p.catch(() => {
      if (repoPromise === p) repoPromise = null;
    });
    repoPromise = p;
  }
  return repoPromise;
}

// Connect client MessagePorts to the repo for sync
async function connectPort(port: MessagePort) {
  const repo = await getRepo();
  repo.networkSubsystem.addNetworkAdapter(
    new MessageChannelNetworkAdapter(port, { useWeakRef: true })
  );
}

self.addEventListener("message", async (event) => {
  if (event.data.type == "ping") {
    // Keepalive — Chromium idles out service workers after ~30s of inactivity.
    // Reply via the provided port if any; the message event itself also resets
    // the idle timer.
    const [pongPort] = event.ports;
    log("ping");
    if (pongPort) {
      pongPort.postMessage({ type: "pong", workerInstanceId });
      log("pong");
      pongPort.close();
    } else if (event.source) {
      (event.source as unknown as Client).postMessage({
        type: "pong",
        workerInstanceId,
      });
      log("pong");
    }
  } else if (event.data.type == "port") {
    log("received messagechannel");
    const [port] = event.ports;
    const source = event.source as Client | null;
    const id = event.data.id;
    // event.waitUntil keeps the SW alive until the work completes. Without
    // it, the browser can terminate the SW the moment this synchronous block
    // returns, killing the in-flight wasm fetch.
    (event as unknown as FetchEvent).waitUntil(
      connectPort(port).then(
        () => source?.postMessage({ type: "port-ready", id, workerInstanceId }),
        (err) => {
          console.error("connectPort failed", err);
          // Tell the client we failed so it doesn't hang forever.
          source?.postMessage({
            type: "port-failed",
            id,
            error: String(err),
            workerInstanceId,
          });
        }
      )
    );
  } else if (event.data.type == "cachename") {
    const nextCachename = event.data.cachename;
    if (cachename == nextCachename) {
      return;
    }
    console.info(
      `deleting ${cachename} and setting cache name to ${nextCachename}`
    );
    caches.delete(cachename);
    cachename = nextCachename;
  } else if (event.data.type == "debug") {
    debugging = event.data.debug;
    log("serviceworker debugging enabled");
  }
});

// ── Fetch handler ──────────────────────────────────────────────────────

self.addEventListener("fetch", (fetchEvent: FetchEvent) => {
  log("fetch event", fetchEvent.request.url);
  const request = fetchEvent.request;
  if (request.method !== "GET") return fetchEvent.respondWith(fetch(request));
  const url = new URL(fetchEvent.request.url);

  const specialURL = tryParseSpecialUrl(url, self.location);
  if (specialURL) log(`received special request ${specialURL}`);

  fetchEvent.respondWith(
    (async () => {
      const cache = await caches.open(cachename);
      const match = await cache.match(request);

      try {
        if (specialURL) {
          if (match) {
            log(`serving ${specialURL} from cache ${cachename}`);
            const headers = new Headers(match.headers);
            headers.set("cross-origin-embedder-policy", "credentialless");
            headers.set("cross-origin-resource-policy", "cross-origin");
            return new Response(match.body, {
              status: match.status,
              headers,
            });
          }

          const repo = await getRepo();
          const response = await Promise.race([
            resolveAutomergeUrl(repo, specialURL, RESOLVE_TIMEOUT_MS),
            new Promise<never>((_, reject) =>
              setTimeout(
                () =>
                  reject(
                    new Error(`resolve timeout after ${RESOLVE_TIMEOUT_MS}ms`)
                  ),
                RESOLVE_TIMEOUT_MS
              )
            ),
          ]);

          if (response.status === 307) {
            return response;
          }

          if (cacheableStatuses.includes(response.status)) {
            log(`caching ${specialURL}`);
            await cache.put(request, response.clone());
          }

          return response;
        } else {
          const response = await fetch(request).catch(() => null);
          if (response) {
            if (
              cacheableStatuses.includes(response.status) &&
              response.url.match(/^https?\:/)
            ) {
              await cache.put(request, response.clone());
            } else {
              log(
                `skipping uncacheable response code from cache: ${response.status} for ${response.url}`
              );
            }
            return response;
          }
          if (match) return match;
          return new Response("couldnt fetch and no stale", { status: 503 });
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? `${error.message}\n\n${error.stack}`
            : String(error);
        console.error(
          `service worker error resolving ${request.url}${specialURL ? ` (for: ${specialURL})` : ""}.\n${message}`
        );
        if (match) return match;

        return new Response(message, {
          status: 500,
          headers: { "content-type": "text/plain" },
        });
      }
    })()
  );
});
