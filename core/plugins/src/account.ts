import {
  isValidAutomergeUrl,
  type AutomergeUrl,
  type DocHandle,
  type Repo,
} from "@automerge/automerge-repo";
import type { HasPatchworkMetadata } from "@inkandswitch/patchwork-filesystem";
import type { AutomergeRepoKeyhive } from "@automerge/automerge-repo-keyhive";
import { getRegistry } from "./registry/index.js";
import type { DatatypeDescription } from "./datatypes.js";
import { createDocOfDatatype2 } from "./datatypes.js";

/**
 * Site-facing view of the frame's account document. Scalar tool-id fields are
 * populated by AccountDatatype.init on creation. Subdoc URLs are populated
 * lazily by the frame on first mount; code that reads them must tolerate
 * `undefined`.
 */
export type AccountDoc = {
  frameToolId: string;
  accountSidebarToolId: string;
  contextSidebarToolId: string;
  contextToolIds: string[];
  documentToolbarToolIds: string[];

  rootFolderUrl?: AutomergeUrl;
  moduleSettingsUrl?: AutomergeUrl;
  contactUrl?: AutomergeUrl;
};

function isValidAccountDoc(
  doc: any
): doc is Partial<AccountDoc> & HasPatchworkMetadata {
  return (
    doc &&
    typeof doc.frameToolId === "string" &&
    typeof doc.accountSidebarToolId === "string" &&
    typeof doc.contextSidebarToolId === "string" &&
    Array.isArray(doc.contextToolIds) &&
    Array.isArray(doc.documentToolbarToolIds)
  );
}

/**
 * Find-or-create the account document for a site.
 *
 * The site is responsible for remembering *which* account doc to use (stashed
 * in localStorage under `storageKey`) but knows nothing about its shape.
 * Scalar tool-id defaults come from the `account` datatype (typically shipped
 * by the `patchwork-frame` bundle); subdoc URLs (`rootFolderUrl`,
 * `moduleSettingsUrl`, `contactUrl`) are intentionally left for the frame to
 * lazily populate on mount.
 *
 * Resilience: stored accounts are resolved via `findWithProgress` with a
 * timeout so an unavailable doc falls through to "create new" rather than
 * hanging. Stale-shape docs (missing required scalar fields) are rebuilt
 * preserving `rootFolderUrl` / `moduleSettingsUrl` when present.
 *
 * Keyhive-aware behavior (when `hive` is provided): the created account doc
 * is granted sync-server relay access via `hive.addSyncServerRelayToDoc` so
 * the SW can replicate it to other peers.
 *
 * Identity-change recovery: if `previousUrlsStorageKey` is given, every URL
 * we move away from (stale-shape or unreachable) is appended to that list in
 * `storage` so older account docs can be rediscovered later.
 */
export async function resolveAccountHandle<D = AccountDoc>(
  repo: Repo,
  options: {
    storageKey: string;
    previousUrlsStorageKey?: string;
    hive?: AutomergeRepoKeyhive;
    storage?: Pick<Storage, "getItem" | "setItem">;
  }
): Promise<DocHandle<D & HasPatchworkMetadata>> {
  const storage = options.storage ?? globalThis.localStorage;
  const stored = storage.getItem(options.storageKey);

  const previousUrls = options.previousUrlsStorageKey
    ? (JSON.parse(
        storage.getItem(options.previousUrlsStorageKey) || "[]"
      ) as string[])
    : [];

  if (stored && isValidAutomergeUrl(stored)) {
    const progress = repo.findWithProgress<D & HasPatchworkMetadata>(stored);
    const current = progress.peek();
    const accountDocHandle = await new Promise<
      DocHandle<D & HasPatchworkMetadata> | null
    >((resolve) => {
      if (current.state === "ready") {
        resolve(current.handle);
        return;
      }
      const timer = setTimeout(() => {
        unsubscribe();
        resolve(null);
      }, 10_000);
      const unsubscribe = progress.subscribe((state) => {
        if (state.state === "ready") {
          clearTimeout(timer);
          unsubscribe();
          resolve(state.handle);
        }
      });
    });

    if (accountDocHandle) {
      const accountDoc = accountDocHandle.doc() as any;
      if (isValidAccountDoc(accountDoc)) {
        return accountDocHandle;
      }
      console.warn(
        "Old account document detected, creating new account doc with preserved data"
      );
      const replacement = await createAccount<D>(repo, options.hive, {
        rootFolderUrl: accountDoc?.rootFolderUrl,
        moduleSettingsUrl: accountDoc?.moduleSettingsUrl,
      });
      pushPrevious(storage, options.previousUrlsStorageKey, previousUrls, stored);
      storage.setItem(options.storageKey, replacement.url);
      return replacement;
    }

    console.warn("Timed out finding account doc, creating new one");
  }

  const handle = await createAccount<D>(repo, options.hive);
  if (stored) {
    pushPrevious(storage, options.previousUrlsStorageKey, previousUrls, stored);
  }
  storage.setItem(options.storageKey, handle.url);
  return handle;
}

async function createAccount<D>(
  repo: Repo,
  hive: AutomergeRepoKeyhive | undefined,
  preserve?: { rootFolderUrl?: AutomergeUrl; moduleSettingsUrl?: AutomergeUrl }
): Promise<DocHandle<D & HasPatchworkMetadata>> {
  // Race datatype registration against a timeout so a stalled tool-bundle
  // load can't block boot forever. On timeout we fall back to a minimal
  // account doc (scalar defaults will be missing until a later pass).
  const datatypes = getRegistry<DatatypeDescription>("patchwork:datatype");
  const accountDatatype = await Promise.race([
    datatypes.loadWhenReady("account"),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000)),
  ]);

  let handle: DocHandle<D & HasPatchworkMetadata>;
  if (accountDatatype) {
    handle = await createDocOfDatatype2<D>(accountDatatype, repo, undefined, hive);
  } else {
    console.warn(
      "'account' datatype did not register in time; creating minimal account doc"
    );
    handle = await repo.create2<D & HasPatchworkMetadata>();
    if (hive) {
      await hive.addSyncServerRelayToDoc(handle.url);
    }
    handle.change((doc) => {
      (doc as any)["@patchwork"] = { type: "account" };
    });
  }

  if (preserve?.rootFolderUrl || preserve?.moduleSettingsUrl) {
    handle.change((doc) => {
      if (preserve.rootFolderUrl) {
        (doc as any).rootFolderUrl = preserve.rootFolderUrl;
      }
      if (preserve.moduleSettingsUrl) {
        (doc as any).moduleSettingsUrl = preserve.moduleSettingsUrl;
      }
    });
  }

  return handle;
}

function pushPrevious(
  storage: Pick<Storage, "getItem" | "setItem">,
  key: string | undefined,
  list: string[],
  url: string
): void {
  if (!key || list.includes(url)) return;
  list.push(url);
  storage.setItem(key, JSON.stringify(list));
}
