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

const RETRY_INTERVAL_MS = 5000;
const MAX_RETRIES = 12;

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

  private failedSettingsUrls: AutomergeUrl[] = [];
  private failedModuleUrls: Set<string> = new Set();
  private retrying = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryCount = 0;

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
      this.urls.map(async (url) => this.repo.find<ModuleSettingsDoc>(url))
    );

    this.handles = [];
    this.failedSettingsUrls = [];

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status === "fulfilled") {
        this.handles.push(result.value);
      } else {
        console.warn(`[ModuleWatcher] settings URL failed: ${this.urls[i]}`, result.reason);
        this.failedSettingsUrls.push(this.urls[i]);
      }
    }

    for (const handle of this.handles) {
      handle.addListener("change", this.onChange);
    }
    await this.load();
    this.scheduleRetry();
  }

  async loadModules(modules: string[], cacheBust?: string) {
    await Promise.all(
      modules.map(async (importName) => {
        this.setDocWatcher(importName);
        await this.report(importName, cacheBust).catch((error) => {
          this.failedModuleUrls.add(importName);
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

  private async importModuleSafe(importName: string, cacheBust?: string): Promise<any | null> {
    try {
      const valid = isValidAutomergeUrl(importName);
      const mod = await (valid
        ? importModuleFromFolderDocUrl(importName, cacheBust)
        : import(/* @vite-ignore */ importName));
      return mod;
    } catch (error) {
      console.error(
        `%c Failed to import ${importName}`,
        "color: #000, background: #ffbcef",
        error
      );
      return null;
    }
  }

  private async report(importName: string, cacheBust?: string) {
    const mod = await this.importModuleSafe(importName, cacheBust);
    if (mod) {
      this.failedModuleUrls.delete(importName);
      this.onLoad(importName, mod);
    } else {
      this.failedModuleUrls.add(importName);
    }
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
        this.report(versionedImport);
      });
    });
  }

  private async load() {
    if (!this.handles) throw new Error("No handles");
    const promises = this.handles.map((handle) => {
      const doc = handle.doc();
      const { modules = [] } = doc;
      return this.loadModules(modules);
    });
    await Promise.all(promises);
  }

  private get hasFailures(): boolean {
    return this.failedSettingsUrls.length > 0 || this.failedModuleUrls.size > 0;
  }

  /** Reset retry budget and immediately retry any failures. Call this when
   *  the network becomes available (e.g., on keyhive ingest-remote). */
  resetRetries() {
    if (!this.hasFailures) return;
    this.retryCount = 0;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    this.retryFailed();
  }

  private scheduleRetry() {
    if (!this.hasFailures || this.retryCount >= MAX_RETRIES) return;
    this.retryTimer = setTimeout(() => this.retryFailed(), RETRY_INTERVAL_MS);
  }

  private async retryFailed() {
    if (!this.hasFailures || this.retrying) return;
    this.retrying = true;
    this.retryCount++;
    try {
      // Clear unavailable doc handles so that repo.find() creates fresh
      // handles that can sync from the network.
      this.clearUnavailableHandles();
      await new Promise(resolve => setTimeout(resolve, 300));

      // Fire-and-forget: walk folder trees in the background to trigger
      // sync for nested file docs. This doesn't block — it uses .then()
      // chains to cascade through the folder hierarchy as docs sync.
      if (this.failedModuleUrls.size > 0) {
        for (const url of this.failedModuleUrls) {
          if (isValidAutomergeUrl(url)) {
            this.triggerFolderSync(url, 0);
          }
        }
      }

      // Retry failed module settings URLs
      if (this.failedSettingsUrls.length > 0) {
        const retryUrls = [...this.failedSettingsUrls];
        this.failedSettingsUrls = [];

        for (const url of retryUrls) {
          try {
            const handle = await this.repo.find<ModuleSettingsDoc>(url);
            this.handles!.push(handle);
            handle.addListener("change", this.onChange);
            const { modules = [] } = handle.doc();
            await this.loadModules(modules, `_r=${this.retryCount}`);
          } catch (err) {
            console.warn(`[ModuleWatcher] settings URL ${url} still failing:`, err);
            this.failedSettingsUrls.push(url);
          }
        }
      }

      // Retry failed module imports
      if (this.failedModuleUrls.size > 0) {
        const retryUrls = [...this.failedModuleUrls];
        await this.loadModules(retryUrls, `_r=${this.retryCount}`);
      }
    } finally {
      this.retrying = false;
      this.scheduleRetry();
    }
  }

  // Walk a folder doc tree in the background, clearing unavailable child
  // handles and triggering fresh repo.find() calls. Uses .then() chains
  // so it never blocks the caller — as each doc syncs, it discovers
  // subfolders and continues deeper.
  private triggerFolderSync(folderUrl: AutomergeUrl, depth: number) {
    if (depth > 5) return;

    const docId = folderUrl.replace("automerge:", "").split("#")[0];
    const existingHandle = (this.repo.handles as any)[docId] as DocHandle<unknown> | undefined;

    // Only proceed if the folder doc is already ready (don't block on it)
    if (!existingHandle || existingHandle.state !== "ready") return;

    const doc = existingHandle.doc() as FolderDoc | null;
    if (!doc?.docs) return;

    for (const link of doc.docs) {
      // Clear unavailable child handle so repo.find() creates a fresh one
      const childDocId = link.url.replace("automerge:", "").split("#")[0];
      const childHandle = (this.repo.handles as any)[childDocId] as DocHandle<unknown> | undefined;
      if (childHandle?.state === "unavailable") {
        try { this.repo.delete(link.url); } catch {}
      }

      // Trigger sync — don't await, use .then() to recurse into subfolders
      this.repo.find(link.url)
        .then((h) => {
          const childDoc = h.doc();
          if (childDoc && typeof childDoc === "object" && "docs" in childDoc
              && Array.isArray((childDoc as any).docs)) {
            this.triggerFolderSync(link.url as AutomergeUrl, depth + 1);
          }
        })
        .catch(() => {});
    }
  }

  private clearUnavailableHandles() {
    const handles = this.repo.handles as Record<string, DocHandle<unknown>>;
    for (const [documentId, handle] of Object.entries(handles)) {
      if (handle.state === "unavailable") {
        try {
          this.repo.delete(`automerge:${documentId}` as AutomergeUrl);
        } catch {
          // Ignore delete errors
        }
      }
    }
  }
}
