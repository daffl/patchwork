import type { DocHandle, Repo } from "@automerge/automerge-repo";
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
  const initialDoc = {} as D & HasPatchworkMetadata;
  datatype.module.init(initialDoc, repo);
  (initialDoc as any)["@patchwork"] = {
    type: datatype.id,
    suggestedImportUrl: datatype.importUrl,
  };
  if (change) {
    change(initialDoc);
  }

  const handle = await repo.create2<D & HasPatchworkMetadata>(initialDoc);

  // Add sync server with pull access
  if (hive?.syncServer) {
    try {
      const { ContactCard, Access } = await import("@automerge/automerge-repo-keyhive");
      const serverContactCard = ContactCard.fromJson(hive.syncServer.contactCard.toJson());
      if (serverContactCard) {
        const pullAccess = Access.tryFromString("pull");
        if (pullAccess) {
          await hive.addMemberToDoc(handle.url, serverContactCard, pullAccess);
        }
      }
    } catch (err) {
      console.error("[createDocOfDatatype2] Failed to add sync server to doc:", err);
    }
  }

  return handle;
};
