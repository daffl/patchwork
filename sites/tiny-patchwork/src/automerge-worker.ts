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
  const { setupSubduction } =
    await import("@automerge/automerge-repo-subduction-bridge");
  const subductionModule = await import("@automerge/automerge-subduction");
  const { SubductionWebSocket, WebCryptoSigner } = subductionModule;
  console.log("[automerge worker: INIT] Wasm initialized");

  const signer = await WebCryptoSigner.setup();
  console.log("[automerge worker: INIT] WebCryptoSigner ready");

  const { subduction } = await setupSubduction({
    subductionModule,
    signer,
    storageAdapter: new IndexedDBStorageAdapter(),
  });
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

  // Diagnostic: try to find the module-settings doc directly from the worker
  const MODULE_SETTINGS_URL = "automerge:2AxHrYyd6Cs8oGQaK4cHF9nntNb5" as any;
  console.log(
    `[automerge worker: DIAG] attempting to find ${MODULE_SETTINGS_URL}`
  );
  try {
    const handle = await repo.find(MODULE_SETTINGS_URL);
    const doc = handle.doc();
    console.log(
      `[automerge worker: DIAG] found doc, keys:`,
      doc ? Object.keys(doc) : "(null)"
    );
    if (doc && (doc as any).modules) {
      console.log(
        `[automerge worker: DIAG] modules count:`,
        (doc as any).modules.length
      );
    } else {
      console.log(
        `[automerge worker: DIAG] no modules yet, listening for changes...`
      );
      const timeout = setTimeout(() => {
        const d = handle.doc();
        console.log(
          `[automerge worker: DIAG] after 10s, doc keys:`,
          d ? Object.keys(d) : "(null)"
        );
        if (d && (d as any).modules) {
          console.log(
            `[automerge worker: DIAG] modules arrived:`,
            (d as any).modules.length
          );
        } else {
          console.warn(
            `[automerge worker: DIAG] modules still missing after 10s`
          );
        }
      }, 10_000);
      handle.on("change", () => {
        const d = handle.doc();
        if (d && (d as any).modules && (d as any).modules.length > 0) {
          clearTimeout(timeout);
          console.log(
            `[automerge worker: DIAG] modules synced! count:`,
            (d as any).modules.length
          );
        }
      });
    }
  } catch (e) {
    console.error(`[automerge worker: DIAG] failed to find doc:`, e);
  }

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
