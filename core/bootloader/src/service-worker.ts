/// <reference types="service-worker-types" />

import { SwLogger } from "./sw-logger.js";

// Heavy imports — marked external by the service-worker vite plugin,
// resolved to /packages/... URLs at build time. The SW is registered with
// type:"module" so the browser fetches these as regular network requests.
// Uses /slim to avoid top-level await (disallowed in service workers).
// Wasm is fetched from /automerge.wasm (emitted by the vite plugin) instead
// of bundling the ~3MB base64 string.
import { initializeWasm, hasHeads } from "@automerge/automerge/slim";
// eslint-disable-next-line
// @ts-ignore — initSync is a wasm-bindgen runtime helper not in the .d.ts
import { initSync as initSubductionSync } from "@automerge/automerge-subduction/slim";

import {
  Repo,
  isValidAutomergeUrl,
  parseAutomergeUrl,
  stringifyAutomergeUrl,
  type AutomergeUrl,
  type PeerId,
} from "@automerge/automerge-repo/slim";
import { resolvePath } from "@inkandswitch/patchwork-filesystem";

// Small adapters — bundled directly into the SW
import { IndexedDBStorageAdapter } from "@automerge/automerge-repo-storage-indexeddb";
import { MessageChannelNetworkAdapter } from "@automerge/automerge-repo-network-messagechannel";
import { WebSocketClientAdapter } from "@automerge/automerge-repo-network-websocket";
import {
  FrameDemuxer,
  initializeAutomergeRepoKeyhiveRust,
  initKeyhiveWasm,
  verifyingKeyPeerIdWithoutSuffix,
} from "@automerge/automerge-repo-keyhive";

// TEMPORARY: enable debug npm module in SW context (no localStorage available)
let cachename = "default";
let debugging = false;

const RESOLVE_TIMEOUT_MS = 30_000;
// ── Persistent logger ───────────────────────────────────────────────────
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

// Resolves when the main thread tells us the Subduction endpoint(s)
let resolveSubductionConfig: () => void;
let subductionEndpoints: string[] = [];
let siteName = "tiny-patchwork";
const subductionConfigReady = new Promise<void>((resolve) => {
  resolveSubductionConfig = resolve;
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

self.onerror = (event: any, source: any, lineno: any, colno: any, error: any) => {
  console.error("[service worker: ERROR]", {
    event,
    source,
    lineno,
    colno,
    error: error?.message,
    stack: error?.stack,
  });
};

self.addEventListener("unhandledrejection", (event) => {
  console.error("[service worker: UNHANDLED REJECTION]", String(event.reason));
  event.preventDefault();
});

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

let repoHivePromise: Promise<{
  repo: Repo;
  hive: any;
}> | null = null;

function getRepoHive() {
  if (!repoHivePromise) {
    repoHivePromise = (async () => {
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

      initKeyhiveWasm();

      // Wait for the main thread to tell us the Subduction endpoint(s).
      logger.info("waiting for subduction config from main thread");
      await subductionConfigReady;
      logger.info("subduction config received", {
        endpoints: subductionEndpoints,
      });

      const serverUrl = subductionEndpoints[0];
      const keyhiveStorage = new IndexedDBStorageAdapter(
        `${siteName}-keyhive`
      );

      // Rust transport: a single multiplexed WebSocket carries both the
      // subduction handshake/sync (SUH/SUM) and keyhive (SUK) frames.
      // FrameDemuxer owns the socket; its `.subductionTransport` drives
      // sedimentree sync inside the Repo, and the same demuxer is handed
      // to `KeyhiveRustAdapter` for SUK frames. Gating SUK sends on the
      // SUH handshake (`subductionReady`) prevents a documented race.
      // `remotePeerId` defaults to ARK's hardcoded demo server id.
      const demuxer = await FrameDemuxer.connect(serverUrl);
      let resolveSubductionReady: () => void;
      const subductionReady = new Promise<void>((resolve) => {
        resolveSubductionReady = resolve;
      });

      const hive = await initializeAutomergeRepoKeyhiveRust({
        storage: keyhiveStorage,
        peerIdSuffix:
          `${siteName}-worker` + Math.random().toString(36).slice(2),
        demuxer,
        automaticArchiveIngestion: true,
        cachingMode: "periodic",
        subductionReady,
      });

      const signer = await hive.constructSubductionSigner();

      // Audience for the SUH handshake is `host` only, matching
      // `SubductionConnections.ts:44`'s `new URL(url).host` convention.
      // The Rust server's `--service-name` must equal this exact string.
      const serviceName = new URL(serverUrl).host;

      const repo = new Repo({
        storage: new IndexedDBStorageAdapter(),
        signer,
        network: [new WebSocketClientAdapter("wss://sync3.automerge.org")],
        subductionTransports: [
          {
            transport: demuxer.subductionTransport,
            serviceName,
            onConnected: () => resolveSubductionReady(),
          },
        ],
        peerId: hive.peerId,
        enableRemoteHeadsGossiping: true,
        idFactory: hive.idFactory,
      });

      hive.linkRepo(repo);

      (self as any).repo = repo;
      (self as any).hive = hive;
      logger.info("repo constructed, waiting for network subsystem");

      // Don't block on whenReady(). The network subsystem starts with only
      // the subduction adapter, and the MessageChannel adapter is added later
      // via connectPort (which awaits getRepoHive). Blocking here would
      // deadlock that path and starve the fetch handler.
      repo.networkSubsystem.whenReady().then(() => {
        logger.info("repo network subsystem ready");
      });

      // Track unavailable documents for retry
      const unavailableDocs = new Map<string, string>();

      function retryUnavailableDocs() {
        for (const [documentId, url] of unavailableDocs) {
          unavailableDocs.delete(documentId);
          repo.findWithProgress(url as AutomergeUrl);
        }
        repo.shareConfigChanged();
      }

      function trackUnavailable(handle: any) {
        unavailableDocs.set(handle.documentId, handle.url);
        schedulePeriodicRetry();
      }

      repo.on("document", ({ handle }: { handle: any }) => {
        if (handle.state === "unavailable") {
          trackUnavailable(handle);
        } else {
          handle.whenReady(["ready", "unavailable"]).then(() => {
            if (handle.state === "unavailable") {
              trackUnavailable(handle);
            }
          }).catch(() => {});
        }
      });

      let ingestRetryTimer: ReturnType<typeof setTimeout> | null = null;
      let lastIngestRetryRun = 0;
      const INGEST_RETRY_DEBOUNCE_MS = 500;
      const INGEST_RETRY_MAX_DELAY_MS = 1000;

      function debouncedRetryUnavailableDocs() {
        const now = Date.now();
        const elapsed = now - lastIngestRetryRun;

        if (elapsed >= INGEST_RETRY_MAX_DELAY_MS) {
          if (ingestRetryTimer !== null) {
            clearTimeout(ingestRetryTimer);
            ingestRetryTimer = null;
          }
          lastIngestRetryRun = now;
          retryUnavailableDocs();
          return;
        }

        if (ingestRetryTimer !== null) {
          clearTimeout(ingestRetryTimer);
        }
        const delay = Math.min(INGEST_RETRY_DEBOUNCE_MS, INGEST_RETRY_MAX_DELAY_MS - elapsed);
        ingestRetryTimer = setTimeout(() => {
          ingestRetryTimer = null;
          lastIngestRetryRun = Date.now();
          retryUnavailableDocs();
        }, delay);
      }

      (hive.networkAdapter as any).on("ingest-remote", debouncedRetryUnavailableDocs);

      hive.networkAdapter.on("peer-candidate", () => {
        if (unavailableDocs.size > 0) {
          periodicRetryCount = 0;
          retryUnavailableDocs();
          schedulePeriodicRetry();
        }
      });

      const PERIODIC_RETRY_INTERVAL_MS = 1000;
      const MAX_PERIODIC_RETRIES = 60;
      let periodicRetryCount = 0;
      let periodicRetryScheduled = false;

      function schedulePeriodicRetry() {
        if (periodicRetryScheduled) return;
        if (periodicRetryCount >= MAX_PERIODIC_RETRIES) {
          if (unavailableDocs.size > 0) {
            console.warn(`[service worker] max retries reached, ${unavailableDocs.size} docs still unavailable`);
          }
          return;
        }
        if (unavailableDocs.size === 0) return;
        periodicRetryScheduled = true;
        setTimeout(() => {
          periodicRetryScheduled = false;
          periodicRetryCount++;
          retryUnavailableDocs();
          schedulePeriodicRetry();
        }, PERIODIC_RETRY_INTERVAL_MS);
      }

      hive.networkAdapter.whenReady().then(() => {
        (hive.networkAdapter as any).syncKeyhive();
      });

      return { hive, repo };
    })();
    // If construction fails (e.g. wasm fetch errors out because the SW was
    // terminated mid-flight), don't permanently cache the rejection — clear
    // the slot so the next caller can retry from scratch.
    p.catch(() => {
      if (repoHivePromise === p) repoHivePromise = null;
    });
    repoHivePromise = p;
  }
  return repoHivePromise;
}

async function getRepo() {
  const { repo } = await getRepoHive();
  return repo;
}

// Connect client MessagePorts to the repo via keyhive
async function connectPort(port: MessagePort) {
  const { hive, repo } = await getRepoHive();
  const networkAdapter = new MessageChannelNetworkAdapter(port, { useWeakRef: true });
  const onlyShareWithHardcodedServerPeerId = false;
  const periodicallyRequestKeyhiveSync = false;
  const keyhiveNetworkAdapter = hive.createKeyhiveNetworkAdapter(networkAdapter, onlyShareWithHardcodedServerPeerId, periodicallyRequestKeyhiveSync, 2000);

  keyhiveNetworkAdapter.on("message", async (msg: any) => {
    if ((msg.type === "sync" || msg.type === "request") && msg.documentId) {
      const handle = repo.handles[msg.documentId];
      if (!handle || handle.state === "unavailable") {
        const url = `automerge:${msg.documentId}` as AutomergeUrl;
        repo.findWithProgress(url);
        repo.shareConfigChanged();
      }
    }
  });

  keyhiveNetworkAdapter.on("ingest-remote", () => {
    (hive.networkAdapter as any).syncKeyhive?.();
    repo.shareConfigChanged();
  });

  repo.networkSubsystem.addNetworkAdapter(keyhiveNetworkAdapter);
}

self.addEventListener("message", async (event) => {
  if (event.data.type == "ping") {
    const [pongPort] = event.ports;
    log("ping");
    if (pongPort) {
      pongPort.postMessage({ type: "pong" });
      log("pong");
      pongPort.close();
    } else if (event.source) {
      (event.source as unknown as Client).postMessage({ type: "pong" });
      log("pong");
    }
  } else if (event.data.type == "port") {
    log("received messagechannel");
    const [port] = event.ports;
    const source = event.source as Client | null;
    // event.waitUntil keeps the SW alive until the work completes. Without
    // it, the browser can terminate the SW the moment this synchronous block
    // returns, killing the in-flight wasm fetch.
    (event as unknown as FetchEvent).waitUntil(
      connectPort(port).then(
        () => source?.postMessage({ type: "port-ready" }),
        (err) => {
          console.error("connectPort failed", err);
          // Tell the client we failed so it doesn't hang forever.
          source?.postMessage({ type: "port-failed", error: String(err) });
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
  } else if (event.data.type == "set-subduction-endpoints") {
    const urls: string[] = event.data.urls;
    subductionEndpoints = urls;
    if (typeof event.data.siteName === "string" && event.data.siteName) {
      siteName = event.data.siteName;
    }
    resolveSubductionConfig();
    await getRepo();
    const [ackPort] = event.ports;
    if (ackPort) {
      ackPort.postMessage("ready");
      ackPort.close();
    }
    log(`set subduction endpoints: ${urls.join(", ")}`);
  }
});

// ── Automerge URL resolution ───────────────────────────────────────────

async function resolveAutomergeUrl(automergeURL: URL): Promise<Response> {
  const repo = await getRepo();
  const href = automergeURL.href;
  const [maybeAutomergeUrl, ...path] = href.split("/");

  if (!isValidAutomergeUrl(maybeAutomergeUrl)) {
    return new Response("invalid automerge url", { status: 400 });
  }

  // Trim trailing empty path segment
  if (path.length && !path[path.length - 1]) path.pop();

  const { heads, hexHeads, documentId } = parseAutomergeUrl(maybeAutomergeUrl);
  const signal = AbortSignal.timeout(RESOLVE_TIMEOUT_MS);

  if (!heads) {
    const folder = await repo.find(maybeAutomergeUrl, { signal });
    const latestHeads = folder.heads();
    const url = stringifyAutomergeUrl({ documentId, heads: latestHeads });
    let location = `/${encodeURIComponent(url)}`;
    if (path.length) location += `/${path.join("/")}`;
    return Response.redirect(location, 307);
  }

  // Load by documentId only so we can verify the requested heads are actually
  // in our local history. repo.find with a heads-bearing URL returns a view
  // at those heads, which silently materializes garbage if we never synced them.
  const baseHandle = await repo.find(stringifyAutomergeUrl({ documentId }), {
    signal,
  });
  if (!hasHeads(baseHandle.doc(), hexHeads ?? [])) {
    return new Response("heads not found", { status: 404 });
  }
  const rootHandle = baseHandle.view(heads);

  const resolved = await resolvePath(
    repo,
    rootHandle,
    path.map(decodeURIComponent)
  );

  if (!resolved) {
    throw new Error(
      `couldn't resolve ${path.join("/")} in folder at ${maybeAutomergeUrl}`
    );
  }

  const body: BodyInit =
    resolved.content instanceof Uint8Array
      ? (new Uint8Array(resolved.content) as BlobPart)
      : resolved.content;

  const headers = new Headers({ "content-type": resolved.type });
  headers.set("cross-origin-embedder-policy", "credentialless");
  headers.set("cross-origin-resource-policy", "cross-origin");

  return new Response(body, { status: 200, headers });
}

// ── Fetch handler ──────────────────────────────────────────────────────

self.addEventListener("fetch", (fetchEvent: FetchEvent) => {
  log("fetch event", fetchEvent.request.url);
  const request = fetchEvent.request;
  if (request.method !== "GET") return fetchEvent.respondWith(fetch(request));
  const url = new URL(fetchEvent.request.url);

  let specialURL: URL | undefined;

  if (
    url.hostname == self.location.hostname &&
    url.port == self.location.port &&
    url.protocol == self.location.protocol
  ) {
    try {
      specialURL = new URL(decodeURIComponent(url.pathname.slice(1)));
      log(`received special request ${specialURL}`);
    } catch {}
  }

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

          const response = await Promise.race([
            resolveAutomergeUrl(specialURL),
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
        const logger = await slog;
        logger.error(
          `fetch handler threw resolving ${request.url}${specialURL ? ` (for: ${specialURL})` : ""}`,
          {
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
          }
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
