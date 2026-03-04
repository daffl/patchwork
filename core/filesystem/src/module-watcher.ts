import {
  type AutomergeUrl,
  type DocHandle,
  type DocumentId,
  isValidAutomergeUrl,
  type Repo,
} from "@automerge/automerge-repo/slim";
import { importModuleFromFolderDocUrl } from "./packages.js";
import type { HasPatchworkMetadata } from "./metadata.js";
import { FolderDoc } from "./types.js";

export type ModuleSettingsDoc = {
  modules: AutomergeUrl[];
} & HasPatchworkMetadata & {
    "@patchwork": { type: "patchwork:module-settings" };
  };

// todo this can be a function that takes a plugin system and returns a change
// handler

/**
 * This class watches a moduleSettingsDoc and loads modules based on the contents therein.
 * It also watches the modules themselves for changes and reloads them when they change.
 */
export class ModuleWatcher {
  repo: Repo;
  urls: AutomergeUrl[];
  handles: DocHandle<ModuleSettingsDoc>[] | undefined;
  doneLoading: Promise<void>;

  onLoad: (name: string, mod: any) => void;

  private loaded = new Set<string>();
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingRetries = new Set<string>();
  private retryCount = 0;
  private static MAX_RETRIES = 5;
  private static RETRY_BASE_MS = 3000;

  constructor(
    repo: Repo,
    urls: AutomergeUrl | AutomergeUrl[],
    callback: (name: string, mod: any) => void
  ) {
    this.repo = repo;
    this.urls = Array.isArray(urls) ? urls : [urls];
    this.onLoad = callback;
    this.doneLoading = this.init();
  }

  onChange = () => this.load().catch(console.error);

  private async init() {
    const results = await Promise.allSettled(
      this.urls.map(async (url) => {
        const handle = await this.repo.find<ModuleSettingsDoc>(url);

        // If the doc hasn't synced yet (modules property missing), wait for it.
        // An empty array [] is valid state (no user overrides) — don't wait on that.
        const doc = handle.doc();
        if (!doc || !doc.modules) {
          try {
            await new Promise<void>((resolve) => {
              const timeout = setTimeout(() => {
                cleanup();
                resolve();
              }, 30_000);
              const cleanup = () => {
                clearTimeout(timeout);
                handle.removeListener("change", onSync);
              };
              const onSync = () => {
                const d = handle.doc();
                if (
                  d?.modules &&
                  (!Array.isArray(d.modules) || d.modules.length > 0)
                ) {
                  cleanup();
                  resolve();
                }
              };
              handle.addListener("change", onSync);
              onSync();
            });
          } catch {
            // proceed with empty
          }
        }

        return handle;
      })
    );

    this.handles = results
      .filter((result) => result.status == "fulfilled")
      .map((result) => result.value);

    for (const handle of this.handles) {
      handle.addListener("change", this.onChange);
    }
    await this.load();
  }

  async loadModules(modules: string[]) {
    await Promise.all(
      modules.map(async (importName) => {
        this.setDocWatcher(importName);
        await this.announce(importName).catch((error) => {
          console.log(
            new Error(`Failed to load module ${importName}: ${error}`, {
              cause: error,
            })
          );
        });
      })
    );
  }

  async loadSuggestedImportUrl(docUrl: AutomergeUrl) {
    const handle = await this.repo.find<Partial<HasPatchworkMetadata>>(docUrl);
    const doc = handle.doc();
    const url = doc["@patchwork"]?.suggestedImportUrl;
    return url && (await this.loadModules([url]));
  }

  private async importModuleSafe(importName: string): Promise<any | null> {
    try {
      const valid = isValidAutomergeUrl(importName);

      const mod = valid
        ? importModuleFromFolderDocUrl(importName)
        : import(/* @vite-ignore */ importName);
      return mod;
    } catch (error) {
      console.error(
        `%c Failed to import ${importName}`,
        "color: #000, background: #ffbcef",
        error
      );
    }
  }

  private async announce(importName: string) {
    let mod: any;
    try {
      mod = await this.importModuleSafe(importName);
    } catch {
      // will retry
    }
    if (mod) {
      this.loaded.add(importName);
      this.pendingRetries.delete(importName);
      this.onLoad(importName, mod);
    } else if (!this.loaded.has(importName)) {
      this.pendingRetries.add(importName);
      this.scheduleRetry();
    }
  }

  private scheduleRetry() {
    if (this.retryTimer) return;
    if (this.retryCount >= ModuleWatcher.MAX_RETRIES) return;
    const delay = ModuleWatcher.RETRY_BASE_MS * Math.pow(2, this.retryCount);
    this.retryTimer = setTimeout(async () => {
      this.retryTimer = undefined;
      this.retryCount++;
      const pending = [...this.pendingRetries];
      if (!pending.length) return;
      await this.loadModules(pending);
      if (this.pendingRetries.size > 0) {
        this.scheduleRetry();
      }
    }, delay);
  }

  // TODO: This is a bit janky and relies on a bunch of heuristics.
  // It would be better to watch all the files in the folder recursively
  // and to have some relationship with those other than just parsing the URL.
  private setDocWatcher(importName: string) {
    const docUrl = isValidAutomergeUrl(importName)
      ? importName
      : (importName.match(/\/automerge\/(\w+)\//)?.[1] as DocumentId);

    // This is probably a built-in, which is fine!
    if (!docUrl) return;

    this.repo.find<FolderDoc>(docUrl).then((handle) => {
      let previousSyncAtTime = handle.doc().lastSyncAt || 0;
      handle.on("change", () => {
        const lastSyncAt = handle.doc().lastSyncAt || 0;
        if (lastSyncAt <= previousSyncAtTime) return;
        previousSyncAtTime = lastSyncAt;
        const versionedImport = handle.view(handle.heads()).url;
        console.log(`change in ${importName}, reloading at ${versionedImport}`);
        this.announce(versionedImport);
      });
    });
  }

  private async load() {
    if (!this.handles) throw new Error("No handles");
    const promises = this.handles.map((handle) => {
      const doc = handle.doc();
      const { modules = [] } = doc;
      // Coerce to primitive strings — Automerge may return ImmutableString objects
      return this.loadModules(modules.map(String));
    });
    await Promise.all(promises);
  }
}
