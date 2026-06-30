import {
  isValidAutomergeUrl,
  parseAutomergeUrl,
  stringifyAutomergeUrl,
  type DocHandle,
  type Repo,
} from "@automerge/automerge-repo";
import type {
  LoadablePlugin,
  LoadedPlugin,
  PluginDescription,
} from "./registry/types.js";
import type { HasPatchworkMetadata } from "@inkandswitch/patchwork-filesystem";
import type { AutomergeRepoKeyhive } from "@automerge/automerge-repo-keyhive";

// Datatype implementation interface
export type DatatypeImplementation<D = unknown> = {
  init(doc: D, repo: Repo): void;
  getTitle(doc: D): string;
  setTitle?(doc: D, title: string): void;
};

// The Datatype description extends the base PluginDescription
export interface DatatypeDescription extends PluginDescription {
  type: "patchwork:datatype";
  icon: string;
  unlisted?: boolean;
}

// Loadable Datatype description using the generic LoadablePlugin
export type Datatype<D = unknown> = LoadablePlugin<
  DatatypeDescription,
  DatatypeImplementation<D>
>;

// The complete loaded Datatype using the generic Plugin
export type LoadedDatatype<D = unknown> = LoadedPlugin<
  DatatypeDescription,
  DatatypeImplementation<D>
>;

/** Creates a new document initialized with the given datatype using create2 */
export const createDocOfDatatype2 = async <D>(
  datatype: LoadedDatatype<D>,
  repo: Repo,
  change?: (doc: D) => void,
  hive?: AutomergeRepoKeyhive
): Promise<DocHandle<D & HasPatchworkMetadata>> => {
  const handle = await repo.create2<D & HasPatchworkMetadata>();
  // Add sync server with relay access
  if (hive) {
    await hive.addSyncServerRelayToDoc(handle.url);
  }
  const importUrl = datatype.importUrl;
  // `suggestedImportUrl` is heads-free so reopening this document picks up the
  // latest tool; `createdWith` pins the exact version it was created with.
  let suggestedImportUrl = importUrl;
  let createdWith = importUrl;
  if (importUrl && isValidAutomergeUrl(importUrl)) {
    const parsed = parseAutomergeUrl(importUrl);
    suggestedImportUrl = stringifyAutomergeUrl(parsed.documentId);
    if (parsed.heads) {
      createdWith = importUrl;
    } else {
      const pkgHandle = await repo.find(
        stringifyAutomergeUrl(parsed.documentId)
      );
      createdWith = pkgHandle.view(pkgHandle.heads()).url;
    }
  }

  handle.change((doc: D & HasPatchworkMetadata) => {
    datatype.module.init(doc, repo);
    (doc as any)["@patchwork"] = {
      type: datatype.id,
      suggestedImportUrl,
      ...(createdWith ? { createdWith } : {}),
    };
    if (change) {
      change(doc);
    }
  });

  return handle;
};
