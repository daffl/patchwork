/// <reference lib="webworker" />
declare const self: SharedWorkerGlobalScope;
export {};

import type { AutomergeUrl } from "@automerge/vanillajs";

// Catch unhandled promise rejections to prevent them from affecting SharedWorker stability
self.addEventListener("unhandledrejection", (event) => {
  console.error("[SharedWorker] Unhandled promise rejection:", event.reason);
  event.preventDefault();
});

self.addEventListener("connect", (e: MessageEvent) => {
  configureRepoNetworkPort(e.ports[0]);
});

const repoHivePromise = (async () => {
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
  const keyhiveNetwork = new WebSocketClientAdapter("wss://keyhive.sync.automerge.org");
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

  // Trigger immediate keyhive sync on startup
  hive.networkAdapter.whenReady().then(() => {
    (hive.networkAdapter as any).syncKeyhive();
  });

  (self as any).repo = repo;
  (self as any).hive = hive;

  // Track unavailable documents for retry when new keyhive ops are received
  // documentId -> url
  const unavailableDocs = new Map<string, string>();

  repo.on("document", ({ handle }: { handle: any }) => {
    if (handle.state === "unavailable") {
      unavailableDocs.set(handle.documentId, handle.url);
    } else {
      handle.whenReady(["ready", "unavailable"]).then(() => {
        if (handle.state === "unavailable") {
          unavailableDocs.set(handle.documentId, handle.url);
        }
      }).catch(() => {});
    }
  });

  // When keyhive events are ingested, retry unavailable documents
  const retryingDocs = new Set<string>();
  (hive.networkAdapter as any).on("ingest-remote", async () => {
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
  });

  return { hive, repo, unavailableDocs };
})();

async function configureRepoNetworkPort(port: MessagePort) {
  const { hive, repo, unavailableDocs } = await repoHivePromise;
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
        }
      }
    }
  });

  repo.networkSubsystem.addNetworkAdapter(
    keyhiveNetworkAdapter
  );
}
