/// <reference lib="webworker" />
declare const self: SharedWorkerGlobalScope;
export {};

import type { AutomergeUrl } from "@automerge/vanillajs";

const logChannel = new BroadcastChannel("automerge-worker-logs");

function log(level: string, args: any[]) {
  try {
    logChannel.postMessage({
      type: "log",
      level,
      args: args.map((a) =>
        a instanceof Error
          ? { message: a.message, stack: a.stack }
          : typeof a === "object"
            ? JSON.parse(JSON.stringify(a))
            : a
      ),
    });
  } catch {
    // ok
  }
}

const originalConsole = {
  log: console.log.bind(console),
  warn: console.warn.bind(console),
  error: console.error.bind(console),
  info: console.info.bind(console),
};

console.log = (...args) => {
  originalConsole.log(...args);
  log("log", args);
};
console.warn = (...args) => {
  originalConsole.warn(...args);
  log("warn", args);
};
console.error = (...args) => {
  originalConsole.error(...args);
  log("error", args);
};
console.info = (...args) => {
  originalConsole.info(...args);
  log("info", args);
};

// @ts-expect-error i think you're wrong?
self.onerror = (event, source, lineno, colno, error) => {
  log("error", [
    "[automerge worker: ERROR]",
    {
      event,
      source,
      lineno,
      colno,
      error: error?.message,
      stack: error?.stack,
    },
  ]);
};

// Catch unhandled promise rejections to prevent them from affecting SharedWorker stability
self.addEventListener("unhandledrejection", (event) => {
  log("error", [
    "[automerge worker: UNHANDLED REJECTION]",
    String(event.reason),
  ]);
  event.preventDefault();
});

self.addEventListener("connect", (e: MessageEvent) => {
  console.log("[automerge worker: CONNECTED] new client connected");
  configureRepoNetworkPort(e.ports[0]);
});

const repoHivePromise = (async () => {
  console.log("[automerge worker: STARTING] creating repo");
  const { Repo } = await import("@automerge/automerge-repo");
  const { IndexedDBStorageAdapter, WebSocketClientAdapter } = await import(
    "@automerge/vanillajs"
  );
  const {
    initializeAutomergeRepoKeyhive,
    initKeyhiveWasm,
    setPanicHook,
    verifyingKeyPeerIdWithoutSuffix,
  } = await import("@automerge/automerge-repo-keyhive");

  initKeyhiveWasm();
  // setPanicHook();

  const keyhiveStorage = new IndexedDBStorageAdapter("tiny-patchwork-keyhive");
  const keyhiveNetwork = new WebSocketClientAdapter("ws://localhost:3030");
  // const keyhiveNetwork = new WebSocketClientAdapter("wss://keyhive.sync.automerge.org");

  const hive = await initializeAutomergeRepoKeyhive({
    storage: keyhiveStorage,
    peerIdSuffix: "tiny-patchwork-worker" + Math.random().toString(36).slice(2),
    networkAdapter: keyhiveNetwork,
    automaticArchiveIngestion: true,
    cacheHashes: true,
    onlyShareWithHardcodedServerPeerId: true,
  });

  const hiveBasePeerId = verifyingKeyPeerIdWithoutSuffix(hive.peerId);
  const syncServerBasePeerId = hive.syncServer
    ? verifyingKeyPeerIdWithoutSuffix(hive.syncServer.peerId)
    : null;

  const repo = new Repo({
    storage: new IndexedDBStorageAdapter(),
    network: [hive.networkAdapter],
    peerId: hive.peerId,
    sharePolicy: async (peerId) => {
      const basePeerId = verifyingKeyPeerIdWithoutSuffix(peerId);
      return basePeerId === hiveBasePeerId || basePeerId === syncServerBasePeerId;
    },
    idFactory: hive.idFactory,
  });

  hive.linkRepo(repo);

  // Diagnostic: log when any document handle receives changes in the SharedWorker
  repo.on("document", ({ handle }: { handle: any }) => {
    handle.on("change", ({ patches }: { patches: any[] }) => {
      console.log(
        `[SW-repo] doc change: url=${handle.url} patches=${patches?.length ?? 0}`
      );
    });
  });

  // Reset retry budget when a peer connects — the previous retries may have
  // all failed because there was no server connection
  hive.networkAdapter.on("peer-candidate", () => {
    if (unavailableDocs.size > 0) {
      periodicRetryCount = 0;
      retryUnavailableDocs();
      schedulePeriodicRetry();
    }
  });

  // Trigger immediate keyhive sync on startup
  hive.networkAdapter.whenReady().then(() => {
    (hive.networkAdapter as any).syncKeyhive();
  });

  console.log("[automerge worker: READY] repo created");

  (self as any).repo = repo;
  (self as any).hive = hive;

  // Track unavailable documents for retry when new keyhive ops are received
  // documentId -> url
  const unavailableDocs = new Map<string, string>();
  const retryingDocs = new Set<string>();

  function retryUnavailableDocs() {
    if (unavailableDocs.size === 0) return;

    for (const [documentId, url] of unavailableDocs) {
      if (retryingDocs.has(documentId)) continue;

      retryingDocs.add(documentId);
      unavailableDocs.delete(documentId);

      (async () => {
        try {
          // TODO: We call repo.delete because the doc handle can get stuck
          // in unavailable state. This is an automerge-repo bug.
          try {
            repo.delete(url as AutomergeUrl);
          } catch {
            // Ignore delete errors
          }
          // Wait for sync state removal to complete
          await new Promise(resolve => setTimeout(resolve, 300));

          await repo.find(url as AutomergeUrl);
          repo.shareConfigChanged();
        } catch {
          unavailableDocs.set(documentId, url);
        } finally {
          retryingDocs.delete(documentId);
        }
      })();
    }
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

  // When keyhive events are ingested, retry unavailable documents
  (hive.networkAdapter as any).on("ingest-remote", retryUnavailableDocs);

  // Periodic retry for non-keyhive docs (e.g., module folder file docs)
  // that won't trigger ingest-remote
  const PERIODIC_RETRY_INTERVAL_MS = 5000;
  const MAX_PERIODIC_RETRIES = 12;
  let periodicRetryCount = 0;
  let periodicRetryScheduled = false;

  function schedulePeriodicRetry() {
    if (periodicRetryScheduled) return;
    if (periodicRetryCount >= MAX_PERIODIC_RETRIES) {
      if (unavailableDocs.size > 0) {
        console.warn(`[SharedWorker] max retries reached, ${unavailableDocs.size} docs still unavailable`);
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

  return { hive, repo, unavailableDocs, schedulePeriodicRetry };
})();

async function configureRepoNetworkPort(port: MessagePort) {
  const { hive, repo, unavailableDocs, schedulePeriodicRetry } = await repoHivePromise;
  const { MessageChannelNetworkAdapter } = await import("@automerge/vanillajs");
  const networkAdapter = new MessageChannelNetworkAdapter(port, { useWeakRef: true });
  // This network adapter is for communicating with tabs, not the sync server.
  const onlyShareWithHardcodedServerPeerId = false;
  // The tabs will request keyhive sync periodically.
  const periodicallyRequestKeyhiveSync = false;
  const keyhiveNetworkAdapter = hive.createKeyhiveNetworkAdapter(networkAdapter, onlyShareWithHardcodedServerPeerId, periodicallyRequestKeyhiveSync);

  // When a tab asks for a doc we don't have, request it from the sync server
  keyhiveNetworkAdapter.on("message", async (msg: any) => {
    if ((msg.type === "sync" || msg.type === "request") && msg.documentId) {
      const handle = repo.handles[msg.documentId];
      const shouldRequest = !handle || handle.state === "unavailable";
      if (shouldRequest) {
        const url = `automerge:${msg.documentId}` as AutomergeUrl;

        // TODO: We call repo.delete because the doc handle can get stuck
        // in unavailable state. This is an automerge-repo bug.
        if (handle?.state === "unavailable") {
          try {
            repo.delete(url);
          } catch {
            // Ignore delete errors
          }
          // Wait for sync state removal to complete
          await new Promise(resolve => setTimeout(resolve, 300));
        }

        try {
          await repo.find(url);
          repo.shareConfigChanged();
        } catch {
          unavailableDocs.set(msg.documentId, url);
          schedulePeriodicRetry();
        }
      }
    }
  });

  repo.networkSubsystem.addNetworkAdapter(
    keyhiveNetworkAdapter
  );
}
