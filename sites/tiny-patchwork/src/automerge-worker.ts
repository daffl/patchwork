/// <reference lib="webworker" />
declare const self: SharedWorkerGlobalScope;
export {};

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
    docIdFromAutomergeUrl,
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

  (self as any).repo = repo;
  (self as any).hive = hive;

  // Track documents that become unavailable so we can retry them when permissions change
  const unavailableDocs = new Map<string, string>(); // documentId -> url

  repo.on("document", ({ handle }: { handle: any }) => {
    console.debug(`[SharedWorker] Document: ${handle.documentId}, state: ${handle.state}`);

    // Track when handles become unavailable
    if (handle.state === "unavailable") {
      console.debug(`[SharedWorker] Tracking unavailable document: ${handle.documentId}`);
      unavailableDocs.set(handle.documentId, handle.url);
    } else {
      handle.whenReady(["ready", "unavailable"]).then(() => {
        if (handle.state === "unavailable") {
          console.debug(`[SharedWorker] Document became unavailable: ${handle.documentId}`);
          unavailableDocs.set(handle.documentId, handle.url);
        }
      }).catch(() => {});
    }
  });

  // When keyhive events are ingested, retry unavailable documents
  const retryingDocs = new Set<string>(); // Track docs currently being retried
  (hive.networkAdapter as any).on("ingest-remote", async () => {
    console.debug(`[SharedWorker] ingest-remote fired, unavailableDocs.size=${unavailableDocs.size}`);

    if (unavailableDocs.size === 0) return;

    // Wait a bit for sync server to receive the keyhive events
    console.debug(`[SharedWorker] Waiting 2s before retrying...`);
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Retry each doc that isn't already being retried
    for (const [documentId, url] of unavailableDocs) {
      if (retryingDocs.has(documentId)) {
        console.debug(`[SharedWorker] Skipping ${documentId}, already retrying`);
        continue;
      }

      retryingDocs.add(documentId);
      unavailableDocs.delete(documentId);

      // Retry in background
      (async () => {
        try {
          console.log(`[SharedWorker] Retrying document ${documentId}`);
          delete (repo.handles as any)[documentId];
          const handle = await repo.find(url);
          console.log(`[SharedWorker] Retry result for ${documentId}: state=${handle.state}`);
        } catch (e) {
          console.error(`[SharedWorker] Error retrying ${documentId}:`, e);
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
        console.debug(`[SharedWorker] Tab requested doc we don't have or is unavailable, requesting from sync server: ${msg.documentId}, existingState=${handle?.state}`);
        const url = `automerge:${msg.documentId}`;

        // Delete handle if unavailable so we get a fresh handle
        if (handle?.state === "unavailable") {
          delete (repo.handles as any)[msg.documentId];
          console.debug(`[SharedWorker] Deleted unavailable handle: ${msg.documentId}`);
        }

        // Use AbortController for timeout since sync server may silently refuse
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        try {
          // This will request the doc from the sync server
          const fetchedHandle = await repo.find(url, { signal: controller.signal });
          clearTimeout(timeoutId);
          console.debug(`[SharedWorker] Doc received from sync server: ${msg.documentId}, state=${fetchedHandle.state}`);
        } catch (e) {
          clearTimeout(timeoutId);
          // Doc is unavailable or timed out - track it for retry when permissions change
          console.debug(`[SharedWorker] Doc unavailable/timeout: ${msg.documentId}`);
          unavailableDocs.set(msg.documentId, url);
        }
      }
    }
  });

  repo.networkSubsystem.addNetworkAdapter(
    keyhiveNetworkAdapter
  );
}
