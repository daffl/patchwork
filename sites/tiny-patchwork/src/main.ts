import "./styles/global.css";
import setupServiceWorker from "@patchwork/bootloader/setup-service-worker";
import {
  ModuleWatcher,
  type DocLink,
  type FolderDoc,
} from "@patchwork/filesystem";
import { CONTEXT, Context } from "@patchwork/context";
import { registerPatchworkViewElement } from "@patchwork/elements";
import { registerPlugins } from "@patchwork/plugins";
import { initCommands } from "./commands";
import {
  getOrCreateAccountDocHandle,
  TinyPatchworkAccountDoc,
} from "./lib/account-doc";
import { openDocument } from "./lib/navigation";
import {
  DocHandle,
  IndexedDBStorageAdapter,
  isValidAutomergeUrl,
  isValidDocumentId,
  MessageChannelNetworkAdapter,
  parseAutomergeUrl,
  Repo,
  stringifyAutomergeUrl,
  type Doc,
  type UrlHeads,
} from "@automerge/vanillajs";

import { plugins } from "./tools";

declare global {
  interface Window {
    accountDocHandle: DocHandle<TinyPatchworkAccountDoc>;
    CONTEXT: Context;
  }
}

const sharedWorker = new SharedWorker(
  new URL("./automerge-worker.ts", import.meta.url),
  {
    type: "module",
    name: "automerge-repo-shared-worker",
  }
);

async function findFileInFolder(doc: { docs: DocLink[] }, parts: string[]) {
  if (!parts.length) return doc as unknown as Doc<FileEntry>;
  return parts.reduce(
    // @ts-expect-error TODO fix this some day
    async (acc, curr) => {
      let target = ((await acc) as { docs: DocLink[] })?.docs?.find(
        (doc) => doc.name === curr
      );

      if (isValidAutomergeUrl(target?.url)) {
        target = (await repo!.find<DocLink>(target?.url)).doc();
      }

      return target!;
    },
    doc
  ) as unknown as Doc<FileEntry>;
}

type FileEntry = {
  content: string;
  extension: string;
  mimeType: string;
  name: string;
};

/* Create a repo and share any documents we create with our local in-browser storage worker. */
const repo = new Repo({
  network: [new MessageChannelNetworkAdapter(sharedWorker.port)],
  storage: new IndexedDBStorageAdapter("automerge-repo-demo-counter"),
});
(window as any).repo = repo;

await repo.networkSubsystem.whenReady();

const encoder = new TextEncoder();

await setupServiceWorker(async (href, _request) => {
  const url = new URL(href);
  if (url.protocol == "automerge:") {
    const [maybeAutomergeUrl, ...path] = href.split("/");
    if (isValidAutomergeUrl(maybeAutomergeUrl)) {
      const folder = await repo.find<FolderDoc>(maybeAutomergeUrl);
      const file = await findFileInFolder(folder.doc(), path);
      return {
        body: encoder.encode(file.content),
        headers: {
          "content-type": file.mimeType,
        },
      };
    }
  }
});

window.CONTEXT = CONTEXT;

const loadedPlugins = await Promise.all(
  plugins.map(async (plugin) => ({
    ...plugin,
    module: "load" in plugin && (await plugin.load()),
  }))
);

registerPlugins(loadedPlugins, "DEV");

const accountDocHandle = await getOrCreateAccountDocHandle(repo);

window.accountDocHandle = accountDocHandle;

// Initialize global commands
initCommands(accountDocHandle, repo);

const moduleWatcher = new ModuleWatcher(
  accountDocHandle.doc().moduleSettingsUrl,
  [],
  repo,
  (name, mod) => {
    if (Array.isArray(mod.plugins)) {
      if (isValidAutomergeUrl(name)) {
        registerPlugins(mod.plugins, name);
      }
    }
  }
);

registerPatchworkViewElement({ moduleWatcher, repo });

const rootElement = document.getElementById("root")!;

rootElement.setAttribute("doc-url", accountDocHandle.url);
rootElement.setAttribute("tool-id", accountDocHandle.doc().frameToolId);

rootElement.addEventListener("patchwork:open-document", (event) => {
  const params = new URLSearchParams();
  const { url, toolId } = event.detail;
  const { documentId, heads } = parseAutomergeUrl(url);
  params.set("doc", documentId);
  if (heads) params.set("heads", heads?.join("|"));
  if (toolId) params.set("tool", toolId);
  window.location.hash = params.toString();
});

const handleHashChange = async (hash: string) => {
  const params = new URLSearchParams(hash);
  const documentId = params.get("doc");
  const heads = params.get("heads")?.split("|") as UrlHeads | undefined;
  const toolId = params.get("tool");
  if (isValidDocumentId(documentId)) {
    openDocument(
      rootElement,
      stringifyAutomergeUrl({ documentId, heads }),
      toolId ?? undefined
    );
  }
};

// Listen for hash changes and interpret them as Automerge URLs
window.addEventListener("hashchange", () => {
  const hash = window.location.hash;
  handleHashChange(hash.slice(1));
});

if (window.location.hash) {
  const initialAutomergeUrl = window.location.hash.slice(1);
  // todo: actually wait for root to be mounted
  setTimeout(() => {
    handleHashChange(initialAutomergeUrl);
  }, 100);
}
