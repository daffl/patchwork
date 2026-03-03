/// <reference lib="webworker" />

// Fullfat: auto-initializes automerge + Subduction Wasm on import
import { type PeerId } from "@automerge/automerge-repo";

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
  console.log("[automerge worker: CONNECTED] new client connected");
  const port = e.ports[0];
  configureRepoNetworkPort(port);
});

const repoPromise = (async () => {
  console.log("[automerge worker: STARTING] creating repo with Subduction");

  // Fullfat import auto-initializes automerge + Subduction Wasm
  const { Repo } = await import("@automerge/automerge-repo");
  const { IndexedDBStorageAdapter } = await import("@automerge/vanillajs");
  const { SubductionStorageBridge } =
    await import("@automerge/automerge-repo-subduction-bridge");
  const { Subduction, SubductionWebSocket, WebCryptoSigner } =
    await import("@automerge/automerge-subduction");
  console.log("[automerge worker: INIT] Wasm initialized");

  const signer = await WebCryptoSigner.setup();
  console.log("[automerge worker: INIT] WebCryptoSigner ready");

  const storageAdapter = new IndexedDBStorageAdapter();
  const storage = new SubductionStorageBridge(storageAdapter);

  const subduction = await Subduction.hydrate(signer, storage);
  console.log("[automerge worker: INIT] Subduction hydrated from storage");

  const SUBDUCTION_SERVER_URL = "wss://hel.subduction.keyhive.org";
  try {
    const conn = await SubductionWebSocket.tryDiscover(
      new URL(SUBDUCTION_SERVER_URL),
      signer
    );
    await subduction.attach(conn);
    console.log(
      `[automerge worker: CONNECTED] Subduction server at ${SUBDUCTION_SERVER_URL}`
    );
  } catch (e) {
    console.warn(
      "[automerge worker: OFFLINE] No Subduction server, running local-only:",
      e
    );
  }

  const repo = new Repo({
    subduction,
    peerId: ("shared-worker-" +
      (Math.random() * 10000).toString(36).slice(2)) as PeerId,
  });

  console.log("[automerge worker: READY] Repo created with Subduction");
  return repo;
})();

const readyChannel = new BroadcastChannel("automerge-worker-ready");

async function configureRepoNetworkPort(port: MessagePort) {
  const repo = await repoPromise;
  const { MessageChannelNetworkAdapter } = await import("@automerge/vanillajs");
  repo.networkSubsystem.addNetworkAdapter(
    new MessageChannelNetworkAdapter(port, { useWeakRef: true })
  );
  // Signal that this connection's repo is ready (tab may be waiting)
  readyChannel.postMessage({ type: "ready" });
}
