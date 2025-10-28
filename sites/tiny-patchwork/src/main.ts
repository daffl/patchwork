import "./styles/global.css";
import setupServiceWorker, {
  type HandoffResponse,
} from "@patchwork/bootloader/setup-service-worker";
import { ModuleWatcher, type FolderDoc } from "@patchwork/filesystem";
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

async function findFileHandleInFolderHandle(
  folder: DocHandle<FolderDoc>,
  parts: string[]
) {
  if (!parts.length) {
    return folder;
  }

  const partsLength = parts.length;
  for (const [index, part] of parts.entries()) {
    const f = folder.doc();
    console.log({ f });
    const target = f.docs.find((link) => link.name == part);
    if (!isValidAutomergeUrl(target?.url)) {
      throw new Error(
        `couldn't find ${part} in ${f.title} (resolving ${parts.join("/")} in ${folder.url})`
      );
    }
    const fileHandle = await repo.find<FileEntry>(target.url);
    if (index == partsLength - 1) {
      return fileHandle as DocHandle<FileEntry>;
    } else {
      folder = fileHandle as unknown as DocHandle<FolderDoc>;
    }
  }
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

await setupServiceWorker(async (href) => {
  const url = new URL(href);
  if (url.protocol == "automerge:") {
    try {
      const [maybeAutomergeUrl, ...path] = href.split("/");

      if (isValidAutomergeUrl(maybeAutomergeUrl)) {
        const folder = await repo.find<FolderDoc>(maybeAutomergeUrl);

        const { heads } = parseAutomergeUrl(maybeAutomergeUrl);

        if (!heads) {
          const url = stringifyAutomergeUrl({
            documentId: folder.documentId,
            heads: folder.heads(),
          });

          return {
            status: 307,
            headers: {
              location: `/${encodeURIComponent(url)}/${path.join("/")}`,
            },
            cache: false,
          };
        }

        const file = (await findFileHandleInFolderHandle(
          folder,
          path.map(decodeURIComponent)
        )) as DocHandle<FileEntry>;

        return {
          body: encoder.encode(file?.doc().content),
          headers: {
            "content-type": file.doc().mimeType ?? "text/plain",
          } as Record<string, string>,
        };
      }
    } catch (error) {
      console.error({ error });
      return {
        body: `${error}`,
        status: 567,
      } as const;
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
