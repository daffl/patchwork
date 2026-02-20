import "./global.css";

import {
  registerPatchworkViewElement,
  openDocument,
} from "@inkandswitch/patchwork-elements";
import {
  ModuleWatcher,
  createFilesystemHandoffHandler,
} from "@inkandswitch/patchwork-filesystem";
import setup from "@inkandswitch/patchwork-bootloader";
import {
  registerPlugins,
  DatatypeDescription,
  DatatypeImplementation,
  getRegistry,
} from "@inkandswitch/patchwork-plugins";
import {
  getOrCreateLayoutDocHandle,
  TinyPatchworkLayoutDoc,
} from "./layout-doc";
import {
  DocHandle,
  IndexedDBStorageAdapter,
  isValidAutomergeUrl,
  isValidDocumentId,
  MessageChannelNetworkAdapter,
  parseAutomergeUrl,
  Repo,
  stringifyAutomergeUrl,
  WebSocketClientAdapter,
  type AutomergeUrl,
  type UrlHeads,
} from "@automerge/vanillajs";
import * as Automerge from "@automerge/automerge";
import * as AutomergeRepo from "@automerge/automerge-repo";
import { initializeAutomergeRepoKeyhive, initKeyhiveWasm, setPanicHook } from "@automerge/automerge-repo-keyhive";

initKeyhiveWasm();
// setPanicHook();

// !@ TODO: Remove
console.log("THIS IS A DEMO VERSION");

function createSharedWorker() {
  return new SharedWorker(
    new URL("./automerge-worker.ts", import.meta.url),
    {
      type: "module",
      name: "automerge-repo-shared-worker",
    }
  )
}

let sharedWorker: SharedWorker | undefined;

try {
  sharedWorker = createSharedWorker()
} catch (error) {
  console.error("[main.ts] SharedWorker creation failed:", error)
  console.error("Falling back to tab-only repo strategy")
}

const keyhiveStorage = new IndexedDBStorageAdapter("tiny-patchwork-keyhive");
let keyhiveNetwork: AutomergeRepo.NetworkAdapter = new WebSocketClientAdapter("ws://localhost:3030");
// let keyhiveNetwork: AutomergeRepo.NetworkAdapter = new WebSocketClientAdapter("wss://keyhive.sync.automerge.org");
let onlyShareWithHardcodedServerPeerId = true;
if (sharedWorker) {
  keyhiveNetwork = new MessageChannelNetworkAdapter(sharedWorker.port);
  onlyShareWithHardcodedServerPeerId = false;
}
const hive = await initializeAutomergeRepoKeyhive({
  storage: keyhiveStorage,
  peerIdSuffix: "tiny-patchwork" + Math.random().toString(36).slice(2),
  networkAdapter: keyhiveNetwork,
  automaticArchiveIngestion: true,
  cacheHashes: true,
  onlyShareWithHardcodedServerPeerId,
});

// todo maybe we should have a window.patchwork namespace for this?
declare global {
  interface Window {
    accountDocHandle: DocHandle<TinyPatchworkLayoutDoc>;
    Automerge: typeof import("@automerge/automerge");
    AutomergeRepo: typeof import("@automerge/automerge-repo");
    repo: Repo;
    hive: typeof hive;
    getRepoChannel: () => MessagePort;
  }
}

const workerLogChannel = new BroadcastChannel("automerge-worker-logs");
workerLogChannel.onmessage = (event) => {
  const { level, args } = event.data;
  const method = level in console ? level : "log";
  (console as any)[method](...args);
};

const repo = new Repo({
  storage: new IndexedDBStorageAdapter(),
  network: [hive.networkAdapter],
  peerId: hive.peerId,
  idFactory: hive.idFactory,
});

// Diagnostic: log when any document handle receives changes
repo.on("document", ({ handle }: { handle: any }) => {
  handle.on("change", ({ patches }: { patches: any[] }) => {
    console.log(
      `[main-repo] doc change: url=${handle.url} patches=${patches?.length ?? 0}`
    );
  });
});

function getRepoChannel() {
  try {
    const worker = createSharedWorker();
    return worker.port;
  } catch (error) {
    console.error(error);
    console.error("Falling back to tab-only repo strategy");
    const { port1, port2 } = new MessageChannel();
    repo.networkSubsystem.addNetworkAdapter(
      new MessageChannelNetworkAdapter(port1)
    );
    return port2;
  }
}

window.getRepoChannel = getRepoChannel;

document.body.style.background = "#fffffe";

await repo.networkSubsystem.adapters[0].whenReady();
// Trigger keyhive sync immediately so local state (e.g., doc creations from
// a previous session) is exchanged with the SharedWorker before we check access.
(hive.networkAdapter as any).syncKeyhive?.();
await new Promise((resolve) => setTimeout(resolve, 4000));
window.repo = repo;
window.hive = hive;
window.Automerge = Automerge;
window.AutomergeRepo = AutomergeRepo;

// Create account doc BEFORE setup() — setup() may trigger location.reload()
// on first service worker registration, which would interrupt async keyhive
// event saves. By creating the doc first and explicitly saving the keyhive
// archive, we ensure the keyhive state is persisted before any reload.
const accountDocHandle = await getOrCreateLayoutDocHandle(repo, hive);

// Save the full keyhive in-memory state as an archive to IndexedDB.
// create2() updates the Keyhive WASM state synchronously but saves events
// via fire-and-forget async writes. This explicit save captures the complete
// state, so it survives a reload even if individual event saves are interrupted.
await hive.keyhiveStorage.saveKeyhiveWithHash(hive.keyhive);

window.accountDocHandle = accountDocHandle;

const handlers = {
  "automerge:": createFilesystemHandoffHandler(repo),
} as const;

setup(async (href, request) =>
  handlers[new URL(href).protocol as keyof typeof handlers]?.(href, request)
);

const moduleSettingsUrl = accountDocHandle.doc().moduleSettingsUrl;
const moduleWatcher = new ModuleWatcher(
  repo,
  [
    moduleSettingsUrl,
    // tiny patchwork default tools
    "automerge:2LZBb891v37vggWYQPJRbYdyBGGE" as AutomergeUrl,
  ],
  (name, mod) => {
    if (Array.isArray(mod.plugins)) {
      // TODO: maybe get rid of this check?
      if (isValidAutomergeUrl(name)) {
        registerPlugins(mod.plugins, name);
      }
    }
  }
);

// When keyhive events arrive from the SharedWorker, the server connection
// is working. Reset the ModuleWatcher retry budget so it can recover from
// failures that occurred while the connection was down.
(hive.networkAdapter as any).on("ingest-remote", () => {
  moduleWatcher.resetRetries();
});

registerPatchworkViewElement({ moduleWatcher, repo, hive });

const rootElement = document.getElementById("root")!;
rootElement.style.visibility = "hidden";
document.body.style.background = "#fffefe";
const initialParams = new URLSearchParams(location.hash);
if (initialParams.has("frame")) {
  rootElement.setAttribute("tool-id", initialParams.get("frame")!);
  const docUrl = initialParams.get("doc") ?? accountDocHandle.url;
  rootElement.setAttribute("doc-url", docUrl);
} else {
  rootElement.setAttribute("doc-url", accountDocHandle.url);
  rootElement.setAttribute("tool-id", accountDocHandle.doc().frameToolId);
}

rootElement.addEventListener("patchwork:no-tool", (event) => {
  moduleWatcher.loadSuggestedImportUrl(event.detail.url);
});

rootElement.addEventListener("patchwork:open-document", async (event) => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const { url, toolId, type, title } = event.detail;
  const { documentId, heads } = parseAutomergeUrl(url);
  params.set("doc", documentId);
  if (heads) params.set("heads", heads?.join("|"));
  else params.delete("heads");
  if (toolId) params.set("tool", toolId);
  else params.delete("tool");
  if (title) params.set("title", title);
  else params.delete("title");
  if (type) params.set("type", type);
  else params.delete("type");
  window.location.hash = params.toString();

  try {
    const docHandle = await repo.find(stringifyAutomergeUrl({ documentId, heads }));
    const doc = docHandle.doc();
    const docType = type || doc?.["@patchwork"]?.type;
    if (docType) {
      const registry = getRegistry<DatatypeDescription>("patchwork:datatype");
      const datatype = await registry.load(docType);
      if (datatype) {
        const docTitle = (datatype.module as DatatypeImplementation).getTitle(doc);
        if (docTitle) {
          document.title = `${docTitle} | patchwork`;
        }
      }
    }
  } catch (e) {
    console.error("Failed to update document title", e);
  }
});

let firstMount = true;
rootElement.addEventListener("patchwork:mounted", (event) => {
  handleHashChange();
  console.info(`tool mounted`, event.detail.toolId);
  if (event.target != rootElement) return;
  console.info(`root element mounted`);
  if (firstMount) {
    firstMount = false;
    rootElement.style.visibility = "visible";
    document.body.style.background = "";
  }
  setTimeout(() => {
    handleHashChange();
  }, 1000);
});
setTimeout(() => {
  if (firstMount) {
    console.warn("[main.ts] 5s visibility timeout — making root visible without mount event");
    rootElement.style.visibility = "visible";
    document.body.style.background = "";
  }
}, 5000);

const bigPatchworkHashRegex =
  /(?<title>[A-Za-z0-9-]+)--(?<docId>[1-9A-HJ-NP-Za-km-z]+)(?<type>\?=[^&?]+)?/;

const handleHashChange = async () => {
  const hash = window.location.hash.slice(1);
  const legacy = bigPatchworkHashRegex.exec(hash);

  if (legacy) {
    const documentId = legacy.groups?.docId;
    if (isValidDocumentId(documentId)) {
      openDocument(rootElement, stringifyAutomergeUrl({ documentId }));
    }
    return;
  }

  const params = new URLSearchParams(hash);
  const documentId = params.get("doc");
  const heads = params.get("heads")?.split("|") as UrlHeads | undefined;
  const toolId = params.get("tool");
  const title = params.get("title");
  const type = params.get("type");
  const frame = params.get("frame");
  if (frame) {
    rootElement.setAttribute("tool-id", frame);
    const docUrl = initialParams.get("doc") ?? accountDocHandle.url;
    rootElement.setAttribute("doc-url", docUrl);
  }
  if (isValidDocumentId(documentId)) {
    rootElement.dispatchEvent(
      new CustomEvent("patchwork:open-document", {
        detail: {
          url: stringifyAutomergeUrl({ documentId, heads }),
          toolId,
          title,
          type,
        },
      })
    );
  }
};

// Listen for hash changes and interpret them as Automerge URLs
window.addEventListener("hashchange", () => {
  handleHashChange();
});

window.addEventListener("error", (event) => {
  console.info(event);
});

async function uncache(match: string) {
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (request.url.includes(match)) {
        cache.delete(request);
      }
    }
  }
}

(window as any).uncache = uncache;
