/// <reference lib="webworker" />

import { PeerId } from "@automerge/automerge-repo";

declare const self: SharedWorkerGlobalScope;
export {};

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

self.onunhandledrejection = (event) => {
  log("error", [
    "[automerge worker: UNHANDLED REJECTION]",
    String(event.reason),
  ]);
};

self.addEventListener("connect", (e: MessageEvent) => {
  configureRepoNetworkPort(e.ports[0]);
});

const repoPromise = (async () => {
  const { Repo } = await import("@automerge/automerge-repo");
  const { IndexedDBStorageAdapter } = await import("@automerge/vanillajs");
  const subductionModule = await import("@automerge/automerge-subduction");
  const { WebCryptoSigner, Subduction } = subductionModule;
  const { initSubductionModule, SubductionStorageBridge } =
    await import("@automerge/automerge-repo-subduction-bridge");

  initSubductionModule(subductionModule);

  const signer = await WebCryptoSigner.setup();
  const storage = new SubductionStorageBridge(
    new IndexedDBStorageAdapter("patchwork")
  );
  const subduction = await Subduction.hydrate(signer, storage);

  try {
    await subduction.connectDiscover(
      new URL("wss://subduction.sync.inkandswitch.com"),
      signer
    );
    console.log("[automerge worker: CONNECTED] websocket ready");
  } catch (e) {
    console.warn("Subduction sync server unavailable, running local-only", e);
  }

  const repo = new Repo({
    subduction,
    peerId: ("shared-worker-" +
      (Math.random() * 10000).toString(36).slice(2)) as PeerId,
    async sharePolicy(peerId) {
      return peerId.startsWith("storage-server-");
    },
    enableRemoteHeadsGossiping: true,
  });
  repo.subscribeToRemotes([
    "3760df37-a4c6-4f66-9ecd-732039a9385d" as import("@automerge/automerge-repo").StorageId,
  ]);
  console.log("[automerge worker: READY] repo created");
  return repo;
})();

const deleteChannel = new BroadcastChannel("automerge-worker-delete");
deleteChannel.onmessage = async (event) => {
  if (event.data?.type === "delete") {
    const repo = await repoPromise;
    repo.delete(event.data.docId);
    console.log(`[automerge worker: DELETE] deleted ${event.data.docId}`);
  }
};

async function configureRepoNetworkPort(port: MessagePort) {
  const repo = await repoPromise;
  const { MessageChannelNetworkAdapter } = await import("@automerge/vanillajs");
  repo.networkSubsystem.addNetworkAdapter(
    new MessageChannelNetworkAdapter(port, { useWeakRef: true })
  );
}
