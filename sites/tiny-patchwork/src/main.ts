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
// Fullfat: auto-initializes automerge + Subduction Wasm on import
import {
  DocHandle,
  IndexedDBStorageAdapter,
  isValidDocumentId,
  parseAutomergeUrl,
  Repo,
  stringifyAutomergeUrl,
  type AutomergeUrl,
  type UrlHeads,
} from "@automerge/vanillajs";
import * as Automerge from "@automerge/automerge";
import * as AutomergeRepo from "@automerge/automerge-repo";
import * as subductionModule from "@automerge/automerge-subduction";
import { WebCryptoSigner, Subduction } from "@automerge/automerge-subduction";
import {
  initSubductionModule,
  SubductionStorageBridge,
} from "@automerge/automerge-repo-subduction-bridge";

// todo maybe we should have a window.patchwork namespace for this?
declare global {
  interface Window {
    accountDocHandle: DocHandle<TinyPatchworkLayoutDoc>;
    Automerge: typeof import("@automerge/automerge");
    AutomergeRepo: typeof import("@automerge/automerge-repo");
    repo: Repo;
  }
}

// Set the Subduction module reference in both Repo.js and the bridge's storage.js.
// The fullfat import only sets it in Repo.js/helpers — the bridge needs it too
// for SubductionStorageBridge to work during hydration.
initSubductionModule(subductionModule);

const signer = await WebCryptoSigner.setup();
console.log("WebCryptoSigner setup complete, public key:", signer.publicKey);
const storageAdapter = new IndexedDBStorageAdapter("tiny-patchwork");
console.log("IndexedDBStorageAdapter created:", storageAdapter);
const storage = new SubductionStorageBridge(storageAdapter);
console.log("SubductionStorageBridge created:", storage);
const subduction = await Subduction.hydrate(signer, storage);
console.log("Subduction hydrated:", subduction);

// Connect directly to Subduction server (skipping SharedWorker).
// connectDiscover combines discovery + handshake + registration in one call,
// without triggering fullSync() (avoids hanging on stale sedimentree IDs).
const peerId = await subduction.connectDiscover(
  new URL("wss://hel.subduction.keyhive.org"),
  signer
);
console.log("Subduction connected to hel, peer:", peerId);
const repo = new Repo({ subduction });
console.log("Automerge Repo created with Subduction:", repo);

document.body.style.background = "#fffffe";

window.repo = repo;
window.Automerge = Automerge;
window.AutomergeRepo = AutomergeRepo;

// Service worker handles module loading via fetch interception.
// The handoff handler serves Automerge doc content for automerge: URLs.
const handlers = {
  "automerge:": createFilesystemHandoffHandler(repo),
} as const;

setup(async (href, request) =>
  handlers[new URL(href).protocol as keyof typeof handlers]?.(href, request)
);

const accountDocHandle = await getOrCreateLayoutDocHandle(repo);

window.accountDocHandle = accountDocHandle;

registerPatchworkViewElement({ repo });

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

const defaultToolsUrl =
  "automerge:2avjv6U8Uh8EzfpvRihiiqLEY5uz" as AutomergeUrl;

function onModuleLoaded(name: string, mod: any) {
  if (Array.isArray(mod.plugins)) {
    registerPlugins(mod.plugins, name);
  }
}

console.log(
  "[main] creating ModuleWatcher with defaultToolsUrl:",
  defaultToolsUrl
);
console.log(
  "[main] accountDoc moduleSettingsUrl:",
  accountDocHandle.doc().moduleSettingsUrl
);
const moduleWatcher = new ModuleWatcher(
  repo,
  [defaultToolsUrl, accountDocHandle.doc().moduleSettingsUrl],
  onModuleLoaded
);
console.log("[main] ModuleWatcher created, awaiting doneLoading...");
moduleWatcher.doneLoading
  .then(() => {
    console.log("[main] ModuleWatcher doneLoading resolved");
  })
  .catch((e) => {
    console.error("[main] ModuleWatcher doneLoading rejected:", e);
  });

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
    const docHandle = await repo.find(
      stringifyAutomergeUrl({ documentId, heads })
    );
    const doc = docHandle.doc();
    const docType = type || doc?.["@patchwork"]?.type;
    if (docType) {
      const registry = getRegistry<DatatypeDescription>("patchwork:datatype");
      const datatype = await registry.load(docType);
      if (datatype) {
        const docTitle = (datatype.module as DatatypeImplementation).getTitle(
          doc
        );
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
  //console.info(`tool mounted`, event.detail.toolId);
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
    rootElement.style.visibility = "visible";
    document.body.style.background = "";
  }
}, 12000);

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
