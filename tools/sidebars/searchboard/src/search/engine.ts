import { type AutomergeUrl, type DocHandle, Repo } from "@automerge/automerge-repo";
import { MessageChannelNetworkAdapter } from "@automerge/automerge-repo-network-messagechannel";
import * as Automerge from "@automerge/automerge";
import type { DocLink } from "@inkandswitch/patchwork-filesystem";
import {
  getRegistry,
  type LoadedPlugin,
} from "@inkandswitch/patchwork-plugins";
import type {
  IndexDescription,
  IndexedFolderDoc,
  IndexDoc,
  HeadsEntry,
  IndexImplementation,
  ParsedQuery,
  SearchResult,
  SearchMatch,
} from "./types.ts";

const log = (...args: unknown[]) =>
  console.log("[searchboard:engine]", ...args);
const warn = (...args: unknown[]) =>
  console.warn("[searchboard:engine]", ...args);

const ENGINE_VERSION = 2;

type IndexerEntry = {
  id: string;
  impl: IndexImplementation<any, any>;
  state: any;
};

type PendingIndex = { indexerId: string; url: AutomergeUrl };

type FolderInfo = {
  url: AutomergeUrl;
  handle: DocHandle<IndexedFolderDoc>;
  indexHandles: Map<string, DocHandle<IndexDoc>>;
  pendingIndexes: PendingIndex[];
  indexed: boolean;
  hasLegacyFormat: boolean;
  missingEngineVersion: boolean;
};

export type EngineStats = {
  folders: number;
  indexedFolders: number;
  malformedFolders: number;
  indexers: number;
  trackedDocs: number;
};

export type InitProgress = {
  phase: "folders" | "indexes";
  loaded: number;
  total: number;
};

export type FolderIndexStatus = {
  indexed: boolean;
  hasLegacyFormat: boolean;
  missingEngineVersion: boolean;
  indexerIds: string[];
  state: "normal" | "stale";
};

export type SearchEngine = {
  init(
    folderUrl: AutomergeUrl,
    repo: Repo,
    onProgress?: (progress: InitProgress) => void
  ): Promise<void>;
  search(query: ParsedQuery): Promise<SearchResult[]>;
  indexFolder(
    folderUrl: AutomergeUrl,
    options?: {
      recursive?: boolean;
      onProgress?: (current: number, total: number) => void;
    }
  ): Promise<void>;
  indexDoc(docUrl: AutomergeUrl): Promise<void>;
  clearIndexes(): void;
  clearFolderIndexes(folderUrl: AutomergeUrl): void;
  compactFolderIndexes(folderUrl: AutomergeUrl): void;
  repairAllIndexes(): { repaired: number; legacy: number; versionFixed: number };
  stats(): EngineStats;
  destroy(): void;
  isIndexed(folderUrl: AutomergeUrl): boolean;
  folderIndexStatus(folderUrl: AutomergeUrl): FolderIndexStatus | undefined;
  versionWarning: string | null;
};

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    const mc = new MessageChannel();
    mc.port1.onmessage = () => resolve();
    mc.port2.postMessage(undefined);
  });
}

const DOC_LOAD_TIMEOUT_MS = 3000;
const INDEX_DOC_LOAD_TIMEOUT_MS = 10000;

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out loading ${label} after ${ms}ms`)),
      ms
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

function createWorkerRepo(): Repo | null {
  try {
    const getRepoChannel = (window as any).getRepoChannel as (() => MessagePort) | undefined;
    if (!getRepoChannel) {
      log("getRepoChannel not available, falling back to main-thread repo");
      return null;
    }
    const port = getRepoChannel();
    const workerRepo = new Repo({
      network: [new MessageChannelNetworkAdapter(port)],
      peerId: `searchboard-${Math.random().toString(36).slice(2)}` as any,
      enableRemoteHeadsGossiping: true,
    });
    log("Created storage-less repo connected to shared worker");
    return workerRepo;
  } catch (e) {
    warn("Failed to create worker repo, falling back to main-thread repo", e);
    return null;
  }
}

export function createSearchEngine(): SearchEngine {
  let repo: Repo;
  let readRepo: Repo;
  let indexers: IndexerEntry[] = [];
  const folders = new Map<AutomergeUrl, FolderInfo>();
  const reverseLookup = new Map<AutomergeUrl, Set<AutomergeUrl>>();
  const cleanups: (() => void)[] = [];
  let destroyed = false;
  let _versionWarning: string | null = null;

  // ── Staleness helpers ──

  function shouldProceedWithIndexing(
    doc: Automerge.Doc<unknown>,
    headsEntry: HeadsEntry | undefined
  ): boolean {
    if (!headsEntry) return true;
    const docHeads = Automerge.getHeads(doc);
    if (docHeads.every((h) => headsEntry.past[h])) return false;
    const storedCurrent = Object.keys(
      headsEntry.current
    ) as unknown as Automerge.Heads;
    return Automerge.hasHeads(doc, storedCurrent);
  }

  function applyHeadsUpdate(
    mutableHeads: any,
    docUrl: AutomergeUrl,
    doc: Automerge.Doc<unknown>
  ): void {
    const newCurrent: Record<string, true> = {};
    for (const h of Automerge.getHeads(doc)) newCurrent[h] = true;

    const existing = mutableHeads[docUrl] as HeadsEntry | undefined;
    const newPast: Record<string, true> = {};

    if (existing?.past) {
      for (const h of Object.keys(existing.past)) newPast[h] = true;
    }
    if (existing?.current) {
      for (const h of Object.keys(existing.current)) newPast[h] = true;
    }
    for (const h of Object.keys(newCurrent)) newPast[h] = true;

    if (!mutableHeads[docUrl]) mutableHeads[docUrl] = {};
    mutableHeads[docUrl].current = newCurrent;
    mutableHeads[docUrl].past = newPast;
  }

  function recordSeenHeads(
    mutableHeads: any,
    docUrl: AutomergeUrl,
    doc: Automerge.Doc<unknown>
  ): void {
    const entry = mutableHeads[docUrl];
    if (!entry) return;
    if (!entry.past) entry.past = {};
    for (const h of Automerge.getHeads(doc)) {
      entry.past[h] = true;
    }
  }

  // ── Data helpers ──

  function collectDataSections(indexerId: string): any[] {
    const sections: any[] = [];
    for (const folder of folders.values()) {
      const handle = folder.indexHandles.get(indexerId);
      if (!handle) continue;
      const doc = handle.doc();
      if (doc?.data != null) sections.push(doc.data);
    }
    return sections;
  }

  function rebuildAllStates(): void {
    for (const indexer of indexers) {
      indexer.state = indexer.impl.build(collectDataSections(indexer.id));
    }
  }

  let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleRebuild(): void {
    if (rebuildTimer) return;
    rebuildTimer = setTimeout(() => {
      rebuildTimer = undefined;
      if (!destroyed) rebuildAllStates();
    }, 500);
  }

  // ── Folder tree helpers ──

  function buildReverseLookup(
    folderUrl: AutomergeUrl,
    docs: DocLink[]
  ): void {
    for (const link of docs) {
      if (link.type === "folder") continue;
      let set = reverseLookup.get(link.url);
      if (!set) {
        set = new Set();
        reverseLookup.set(link.url, set);
      }
      set.add(folderUrl);
    }
  }

  async function collectAllDocLinks(
    rootUrl: AutomergeUrl,
    recursive: boolean,
    visited = new Set<AutomergeUrl>()
  ): Promise<{ folderUrl: AutomergeUrl; link: DocLink }[]> {
    if (destroyed) return [];
    if (visited.has(rootUrl)) return [];
    visited.add(rootUrl);

    let handle: DocHandle<IndexedFolderDoc>;
    try {
      handle = await withTimeout(
        readRepo.find<IndexedFolderDoc>(rootUrl),
        DOC_LOAD_TIMEOUT_MS,
        `folder ${rootUrl}`
      );
    } catch (e) {
      warn("Failed to load folder for collection", rootUrl, e);
      return [];
    }

    await yieldToMain();
    if (destroyed) return [];

    const doc = handle.doc();
    if (!doc?.docs) return [];

    const result: { folderUrl: AutomergeUrl; link: DocLink }[] = [];
    const subfolders: DocLink[] = [];

    for (const link of doc.docs) {
      if (link.type === "folder") {
        if (recursive) subfolders.push(link);
      } else {
        result.push({ folderUrl: rootUrl, link });
      }
    }

    for (const link of subfolders) {
      if (destroyed) return result;
      const sub = await collectAllDocLinks(link.url, true, visited);
      result.push(...sub);
    }

    return result;
  }

  function getEngineVersion(doc: IndexedFolderDoc): number | undefined {
    const indexes = doc["@patchwork"]?.indexes;
    if (!indexes) return undefined;
    const v = indexes["@engine-version"];
    return typeof v === "number" ? v : undefined;
  }

  async function walkFolderTree(
    rootUrl: AutomergeUrl,
    visited: Set<AutomergeUrl>
  ): Promise<void> {
    if (destroyed) return;
    if (visited.has(rootUrl)) return;
    visited.add(rootUrl);

    let handle: DocHandle<IndexedFolderDoc>;
    try {
      handle = await withTimeout(
        readRepo.find<IndexedFolderDoc>(rootUrl),
        DOC_LOAD_TIMEOUT_MS,
        `folder ${rootUrl}`
      );
    } catch (e) {
      warn(`Folder ${rootUrl}: timed out or failed`, e);
      return;
    }

    if (destroyed) return;

    const doc = handle.doc();
    if (!doc || !doc.docs) {
      log(`Folder ${rootUrl}: no docs field, skipping`);
      return;
    }

    const rawDoc = doc as any;
    const hasLegacyFormat = !!(
      rawDoc.indexes &&
      typeof rawDoc.indexes === "object" &&
      !doc["@patchwork"]?.indexes
    );
    if (hasLegacyFormat) {
      warn(
        `Folder ${rootUrl}: legacy index format detected (top-level "indexes" without @patchwork wrapper)`
      );
    }

    const folderInfo: FolderInfo = {
      url: rootUrl,
      handle,
      indexHandles: new Map(),
      pendingIndexes: [],
      indexed: false,
      hasLegacyFormat,
      missingEngineVersion: false,
    };
    folders.set(rootUrl, folderInfo);

    buildReverseLookup(rootUrl, doc.docs);

    const indexes = doc["@patchwork"]?.indexes;
    if (indexes && Object.keys(indexes).some((k) => k !== "@engine-version")) {
      const storedVersion = getEngineVersion(doc);

      if (storedVersion === undefined) {
        folderInfo.missingEngineVersion = true;
        warn(`Folder ${rootUrl}: indexes exist but @engine-version is missing`);
      }

      if (storedVersion !== undefined && storedVersion > ENGINE_VERSION) {
        _versionWarning = `Indexes created by newer engine (v${storedVersion} > v${ENGINE_VERSION})`;
        log(`Folder ${rootUrl}: skipping — ${_versionWarning}`);
      } else if (
        storedVersion !== undefined &&
        storedVersion < ENGINE_VERSION
      ) {
        log(
          `Folder ${rootUrl}: engine version ${storedVersion} < ${ENGINE_VERSION}, destroying old indexes`
        );
        handle.change((f: any) => {
          f["@patchwork"].indexes = { "@engine-version": ENGINE_VERSION };
        });
      } else {
        folderInfo.indexed = true;
        for (const [key, value] of Object.entries(indexes)) {
          if (key === "@engine-version") continue;
          const indexerId = key;
          const indexDocUrl = value as AutomergeUrl;

          const indexer = indexers.find((ix) => ix.id === indexerId);
          if (!indexer) continue;

          folderInfo.pendingIndexes.push({
            indexerId,
            url: indexDocUrl,
          });
        }
      }
    }

    const subfolders = doc.docs.filter((link) => link.type === "folder");
    for (const link of subfolders) {
      if (destroyed) return;
      await walkFolderTree(link.url, visited);
    }
  }

  const INDEX_LOAD_CONCURRENCY = 8;

  async function loadPendingIndexDocs(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const allPending: { folder: FolderInfo; pending: PendingIndex }[] = [];
    for (const folder of folders.values()) {
      for (const pending of folder.pendingIndexes) {
        allPending.push({ folder, pending });
      }
    }

    const total = allPending.length;
    let loaded = 0;
    let failed = 0;
    let versionMismatch = 0;
    let slowest = 0;
    let slowestLabel = "";
    onProgress?.(loaded, total);

    async function loadOne(entry: { folder: FolderInfo; pending: PendingIndex }): Promise<void> {
      if (destroyed) return;
      const { folder, pending } = entry;

      const indexer = indexers.find((ix) => ix.id === pending.indexerId);
      if (!indexer) {
        loaded++;
        onProgress?.(loaded, total);
        return;
      }

      const tDoc = performance.now();
      try {
        const indexHandle = await withTimeout(
          readRepo.find<IndexDoc>(pending.url),
          INDEX_DOC_LOAD_TIMEOUT_MS,
          `index ${pending.indexerId}`
        );

        if (destroyed) return;

        const elapsed = performance.now() - tDoc;
        if (elapsed > slowest) {
          slowest = elapsed;
          slowestLabel = `${pending.indexerId}@${folder.url.slice(-8)}`;
        }
        if (elapsed > 500) {
          warn(`  slow index doc: ${pending.indexerId} url=${pending.url} folder=${folder.url} took ${(elapsed / 1000).toFixed(2)}s`);
        }

        const indexDoc = indexHandle.doc();

        if (indexDoc?.indexerVersion !== indexer.impl.version) {
          log(
            `  ${pending.indexerId}: version mismatch (${indexDoc?.indexerVersion} != ${indexer.impl.version}), destroying`
          );
          folder.handle.change((f: any) => {
            delete f["@patchwork"].indexes[pending.indexerId];
          });
          versionMismatch++;
          loaded++;
          onProgress?.(loaded, total);
          return;
        }

        folder.indexHandles.set(pending.indexerId, indexHandle);

        const unsub = indexHandle.on("change", () => {
          if (destroyed) return;
          scheduleRebuild();
        });
        cleanups.push(() => indexHandle.off("change", unsub as any));
      } catch (e) {
        failed++;
        warn(`  ${pending.indexerId}: failed to load index doc (url=${pending.url}, folder=${folder.url})`, e);
      }

      loaded++;
      onProgress?.(loaded, total);
    }

    const inflight = new Set<Promise<void>>();
    for (const entry of allPending) {
      if (destroyed) break;
      const p = loadOne(entry).then(() => { inflight.delete(p); });
      inflight.add(p);
      if (inflight.size >= INDEX_LOAD_CONCURRENCY) {
        await Promise.race(inflight);
      }
    }
    await Promise.all(inflight);

    if (total > 0) {
      log(`  loadIndexDocs: ${total} total, ${failed} failed, ${versionMismatch} version-mismatch, slowest=${(slowest / 1000).toFixed(2)}s (${slowestLabel})`);
    }

    for (const folder of folders.values()) {
      folder.pendingIndexes = [];
    }
  }

  // ── Plugin loading ──

  async function loadIndexerPlugins(): Promise<void> {
    const registry = getRegistry<IndexDescription>("patchwork:index");
    const plugins = registry.all();
    const loadedPlugins = await registry.loadAll(plugins);

    for (const plugin of loadedPlugins) {
      const loaded = plugin as LoadedPlugin<
        IndexDescription,
        IndexImplementation<any, any>
      >;
      indexers.push({
        id: loaded.id,
        impl: loaded.module,
        state: null,
      });
    }

    const unsub = registry.on("registered", async (plugin) => {
      if (destroyed) return;
      try {
        const loaded = await registry.load(plugin.id);
        if (!loaded) return;
        const l = loaded as LoadedPlugin<
          IndexDescription,
          IndexImplementation<any, any>
        >;
        if (indexers.some((ix) => ix.id === l.id)) return;
        indexers.push({
          id: l.id,
          impl: l.module,
          state: null,
        });
        scheduleRebuild();
      } catch (e) {
        warn("Failed to load late-arriving indexer", plugin.id, e);
      }
    });
    cleanups.push(unsub);
  }

  // ── Public API ──

  const engine: SearchEngine = {
    versionWarning: null,

    async init(
      folderUrl: AutomergeUrl,
      r: Repo,
      onProgress?: (progress: InitProgress) => void
    ): Promise<void> {
      repo = r;
      const t0 = performance.now();
      const timings: Record<string, number> = {};

      // Measure main-thread blocking with a PerformanceObserver for long tasks
      let totalBlocked = 0;
      let longTaskCount = 0;
      let longTaskObserver: PerformanceObserver | null = null;
      try {
        longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            totalBlocked += entry.duration;
            longTaskCount++;
          }
        });
        longTaskObserver.observe({ type: "longtask", buffered: false });
      } catch {
        // PerformanceObserver for longtask not supported
      }

      try {
        let t = performance.now();
        await loadIndexerPlugins();
        timings.plugins = performance.now() - t;
        log(
          `Loaded ${indexers.length} indexers: ${indexers.map((ix) => ix.id).join(", ")}`
        );

        // Try to create a storage-less repo connected to the shared worker
        t = performance.now();
        const workerRepo = createWorkerRepo();
        readRepo = workerRepo ?? repo;
        timings.workerRepo = performance.now() - t;

        onProgress?.({ phase: "folders", loaded: 0, total: 0 });
        t = performance.now();
        await walkFolderTree(folderUrl, new Set());
        timings.walkFolders = performance.now() - t;

        if (destroyed) return;

        log(`Folder walk done: ${folders.size} folders`);
        engine.versionWarning = _versionWarning;

        t = performance.now();
        await loadPendingIndexDocs((loaded, total) => {
          onProgress?.({ phase: "indexes", loaded, total });
        });
        timings.loadIndexDocs = performance.now() - t;

        if (destroyed) return;

        await yieldToMain();
        t = performance.now();
        rebuildAllStates();
        timings.rebuildStates = performance.now() - t;

        const elapsed = performance.now() - t0;
        const indexedCount = Array.from(folders.values()).filter(
          (f) => f.indexed
        ).length;
        const breakdown = Object.entries(timings)
          .map(([k, v]) => `${k}=${(v / 1000).toFixed(2)}s`)
          .join(" ");
        log(
          `Init completed in ${(elapsed / 1000).toFixed(2)}s — ${folders.size} folders (${indexedCount} indexed), ${indexers.length} indexers, ${reverseLookup.size} docs`
        );
        log(`  init timings: ${breakdown}`);
        log(`  main-thread blocking: ${(totalBlocked / 1000).toFixed(2)}s across ${longTaskCount} long tasks (repo=${workerRepo ? "worker" : "main-thread"})`);
      } catch (e) {
        warn("Init failed", e);
      } finally {
        longTaskObserver?.disconnect();
      }
    },

    async search(query: ParsedQuery): Promise<SearchResult[]> {
      const hasContent =
        query.terms.length > 0 ||
        query.phrases.length > 0 ||
        Object.keys(query.filters).length > 0;
      if (!hasContent) return [];

      const allResults: SearchResult[][] = await Promise.all(
        indexers.map((ix) =>
          ix.impl.search(query, ix.state).catch((e) => {
            warn(`Indexer ${ix.id} search failed`, e);
            return [] as SearchResult[];
          })
        )
      );

      let allowedDocs: Set<AutomergeUrl> | null = null;
      if (query.filters["type"]) {
        const dtIndexer = indexers.find((ix) => ix.id === "datatype");
        if (dtIndexer) {
          try {
            const dtResults = await dtIndexer.impl.search(query, dtIndexer.state);
            allowedDocs = new Set(dtResults.map((r) => r.docUrl));
          } catch (e) {
            warn("Datatype filter search failed", e);
          }
        }
      }

      const merged = new Map<
        AutomergeUrl,
        { score: number; matches: SearchMatch[] }
      >();

      for (const results of allResults) {
        for (const result of results) {
          if (allowedDocs && !allowedDocs.has(result.docUrl)) continue;

          const existing = merged.get(result.docUrl);
          if (existing) {
            existing.score += result.score;
            existing.matches.push(...result.matches);
          } else {
            merged.set(result.docUrl, {
              score: result.score,
              matches: [...result.matches],
            });
          }
        }
      }

      return Array.from(merged.entries())
        .map(([docUrl, data]) => ({
          docUrl,
          score: data.score,
          matches: data.matches,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 50);
    },

    async indexFolder(
      folderUrl: AutomergeUrl,
      options?: {
        recursive?: boolean;
        onProgress?: (current: number, total: number) => void;
      }
    ): Promise<void> {
      const t0 = performance.now();
      const timings = { collect: 0, loadDocs: 0, index: 0, write: 0, sweep: 0, rebuild: 0 };
      const perIndexer: Record<string, { index: number; write: number; docs: number }> = {};
      for (const ix of indexers) perIndexer[ix.id] = { index: 0, write: 0, docs: 0 };
      let skippedDocs = 0;
      let failedDocs = 0;
      let slowestDoc = 0;
      let slowestDocLabel = "";

      let totalBlocked = 0;
      let longTaskCount = 0;
      let longTaskObserver: PerformanceObserver | null = null;
      try {
        longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            totalBlocked += entry.duration;
            longTaskCount++;
          }
        });
        longTaskObserver.observe({ type: "longtask", buffered: false });
      } catch {}

      try {

      const tc0 = performance.now();
      const allLinks = await collectAllDocLinks(
        folderUrl,
        options?.recursive ?? false
      );
      timings.collect = performance.now() - tc0;

      const total = allLinks.length;
      let current = 0;

      options?.onProgress?.(current, total);

      const folderGroups = new Map<AutomergeUrl, DocLink[]>();
      for (const { folderUrl: fUrl, link } of allLinks) {
        let group = folderGroups.get(fUrl);
        if (!group) {
          group = [];
          folderGroups.set(fUrl, group);
        }
        group.push(link);
      }

      for (const [fUrl, links] of folderGroups) {
        let folderInfo = folders.get(fUrl);
        if (!folderInfo) {
          try {
            const handle = await withTimeout(
              readRepo.find<IndexedFolderDoc>(fUrl),
              DOC_LOAD_TIMEOUT_MS,
              `folder ${fUrl}`
            );
            folderInfo = {
              url: fUrl,
              handle,
              indexHandles: new Map(),
              pendingIndexes: [],
              indexed: false,
              hasLegacyFormat: false,
              missingEngineVersion: false,
            };
            folders.set(fUrl, folderInfo);
            const doc = handle.doc();
            if (doc?.docs) buildReverseLookup(fUrl, doc.docs);
          } catch (e) {
            warn("Failed to load folder for indexing", fUrl, e);
            current += links.length;
            options?.onProgress?.(current, total);
            continue;
          }
        }

        for (const indexer of indexers) {
          if (!folderInfo.indexHandles.has(indexer.id)) {
            const indexDocHandle = repo.create<IndexDoc>();
            indexDocHandle.change((d: any) => {
              d["@patchwork"] = { type: "patchwork:index-data" };
              d.indexerId = indexer.id;
              d.indexerVersion = indexer.impl.version;
              d.heads = {};
              d.data = {};
            });

            folderInfo.handle.change((f: any) => {
              if (!f["@patchwork"]) f["@patchwork"] = {};
              if (!f["@patchwork"].indexes) f["@patchwork"].indexes = {};
              f["@patchwork"].indexes["@engine-version"] = ENGINE_VERSION;
              f["@patchwork"].indexes[indexer.id] = indexDocHandle.url;
            });

            folderInfo.indexHandles.set(indexer.id, indexDocHandle);

            const unsub = indexDocHandle.on("change", () => {
              if (destroyed) return;
              scheduleRebuild();
            });
            cleanups.push(() => indexDocHandle.off("change", unsub as any));
          }
        }

        folderInfo.indexed = true;

        const BATCH_SIZE = 8;
        for (let i = 0; i < links.length; i += BATCH_SIZE) {
          const batch = links.slice(i, i + BATCH_SIZE);

          const tl0 = performance.now();
          const resolved = await Promise.all(
            batch.map(async (link) => {
              try {
                const handle = await withTimeout(
                  readRepo.find(link.url),
                  DOC_LOAD_TIMEOUT_MS,
                  link.name
                );
                return { link, handle, error: null as Error | null };
              } catch (e) {
                warn(`Failed to load doc ${link.name} (${link.url})`, e);
                return {
                  link,
                  handle: null as DocHandle<unknown> | null,
                  error: e as Error,
                };
              }
            })
          );
          timings.loadDocs += performance.now() - tl0;

          for (const { link, handle: docHandle } of resolved) {
            if (!docHandle) {
              failedDocs++;
              current++;
              options?.onProgress?.(current, total);
              continue;
            }

            const fi = folderInfo!;
            const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;

            await Promise.all(
              indexers.map(async (indexer) => {
                const indexHandle = fi.indexHandles.get(indexer.id)!;
                const indexDoc = indexHandle.doc();
                const headsEntry = (indexDoc?.heads as any)?.[link.url] as
                  | HeadsEntry
                  | undefined;

                if (!shouldProceedWithIndexing(rawDoc, headsEntry)) {
                  skippedDocs++;
                  if (
                    headsEntry &&
                    !Automerge.getHeads(rawDoc).every(
                      (h) => headsEntry.past[h]
                    )
                  ) {
                    const tw0 = performance.now();
                    indexHandle.change((d: any) => {
                      if (!d.heads) d.heads = {};
                      recordSeenHeads(d.heads, link.url, rawDoc);
                    });
                    const wt = performance.now() - tw0;
                    timings.write += wt;
                    perIndexer[indexer.id].write += wt;
                  }
                  return;
                }

                try {
                  const ti0 = performance.now();
                  const data = await indexer.impl.index(rawDoc, link);
                  const it = performance.now() - ti0;
                  timings.index += it;
                  perIndexer[indexer.id].index += it;
                  perIndexer[indexer.id].docs++;

                  const tw0 = performance.now();
                  indexHandle.change((d: any) => {
                    if (!d.heads) d.heads = {};
                    if (!d.data) d.data = {};
                    indexer.impl.writeData(d.data, link.url, data);
                    applyHeadsUpdate(d.heads, link.url, rawDoc);
                  });
                  const wt = performance.now() - tw0;
                  timings.write += wt;
                  perIndexer[indexer.id].write += wt;
                } catch (e) {
                  warn(`Indexer ${indexer.id} failed on ${link.name}`, e);
                }
              })
            );

            const docElapsed = performance.now() - tl0;
            if (docElapsed > slowestDoc) {
              slowestDoc = docElapsed;
              slowestDocLabel = link.name ?? link.url.slice(-8);
            }

            current++;
            options?.onProgress?.(current, total);
          }

          await yieldToMain();
        }

        const ts0 = performance.now();
        const folderDoc = folderInfo.handle.doc();
        if (folderDoc?.docs) {
          const docUrlsInFolder = new Set(
            folderDoc.docs
              .filter((l) => l.type !== "folder")
              .map((l) => l.url)
          );
          for (const indexer of indexers) {
            const indexHandle = folderInfo.indexHandles.get(indexer.id);
            if (!indexHandle) continue;
            const indexDoc = indexHandle.doc();
            if (!indexDoc?.heads) continue;

            const orphaned = Object.keys(indexDoc.heads).filter(
              (url) => !docUrlsInFolder.has(url as AutomergeUrl)
            );
            if (orphaned.length > 0) {
              indexHandle.change((d: any) => {
                for (const url of orphaned) {
                  delete d.heads[url];
                  indexer.impl.removeData(d.data, url as AutomergeUrl);
                }
              });
            }
          }
        }
        timings.sweep += performance.now() - ts0;
      }

      const tr0 = performance.now();
      rebuildAllStates();
      timings.rebuild = performance.now() - tr0;

      const elapsed = performance.now() - t0;
      const fmt = (ms: number) => (ms / 1000).toFixed(2) + "s";
      log(`indexFolder completed in ${fmt(elapsed)} — ${total} docs across ${folderGroups.size} folders (${skippedDocs} skipped, ${failedDocs} failed, slowest=${fmt(slowestDoc)} "${slowestDocLabel}")`);
      log(`  timings: collect=${fmt(timings.collect)} load=${fmt(timings.loadDocs)} index=${fmt(timings.index)} write=${fmt(timings.write)} sweep=${fmt(timings.sweep)} rebuild=${fmt(timings.rebuild)}`);
      const ixBreakdown = Object.entries(perIndexer)
        .map(([id, t]) => `${id}: index=${fmt(t.index)} write=${fmt(t.write)} (${t.docs} docs)`)
        .join(", ");
      log(`  per-indexer: ${ixBreakdown}`);
      log(`  main-thread blocking: ${fmt(totalBlocked)} across ${longTaskCount} long tasks`);

      } finally {
        longTaskObserver?.disconnect();
      }
    },

    async indexDoc(docUrl: AutomergeUrl): Promise<void> {
      const folderUrls = reverseLookup.get(docUrl);
      if (!folderUrls || folderUrls.size === 0) return;

      for (const folderUrl of folderUrls) {
        const folderInfo = folders.get(folderUrl);
        if (!folderInfo || !folderInfo.indexed) continue;

        const folderDoc = folderInfo.handle.doc();
        if (!folderDoc?.docs) continue;

        const link = folderDoc.docs.find((l) => l.url === docUrl);
        if (!link) continue;

        try {
          const docHandle = await withTimeout(
            readRepo.find(link.url),
            DOC_LOAD_TIMEOUT_MS,
            link.name
          );

          const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;

          for (const indexer of indexers) {
            const indexHandle = folderInfo.indexHandles.get(indexer.id);
            if (!indexHandle) continue;

            const indexDoc = indexHandle.doc();
            const headsEntry = (indexDoc?.heads as any)?.[docUrl] as
              | HeadsEntry
              | undefined;

            if (!shouldProceedWithIndexing(rawDoc, headsEntry)) {
              if (
                headsEntry &&
                !Automerge.getHeads(rawDoc).every((h) => headsEntry.past[h])
              ) {
                indexHandle.change((d: any) => {
                  if (!d.heads) d.heads = {};
                  recordSeenHeads(d.heads, docUrl, rawDoc);
                });
              }
              continue;
            }

            try {
              const data = await indexer.impl.index(rawDoc, link);

              indexHandle.change((d: any) => {
                if (!d.heads) d.heads = {};
                if (!d.data) d.data = {};
                indexer.impl.writeData(d.data, docUrl, data);
                applyHeadsUpdate(d.heads, docUrl, rawDoc);
              });

              indexer.state = indexer.impl.update(
                indexer.state,
                docUrl,
                data
              );
            } catch (e) {
              warn(`Indexer ${indexer.id} failed on ${link.name}`, e);
            }
          }
        } catch (e) {
          warn(`Failed to load doc ${docUrl}`, e);
        }
      }
    },

    clearIndexes(): void {
      for (const folder of folders.values()) {
        if (!folder.indexed) continue;
        folder.handle.change((f: any) => {
          if (f["@patchwork"]?.indexes) {
            f["@patchwork"].indexes = {};
          }
        });
        folder.indexHandles.clear();
        folder.indexed = false;
      }
      for (const indexer of indexers) {
        indexer.state = null;
      }
      log("Cleared all indexes");
    },

    clearFolderIndexes(folderUrl: AutomergeUrl): void {
      const folder = folders.get(folderUrl);
      if (!folder || !folder.indexed) return;
      folder.handle.change((f: any) => {
        if (f["@patchwork"]?.indexes) {
          f["@patchwork"].indexes = {};
        }
      });
      folder.indexHandles.clear();
      folder.indexed = false;
      rebuildAllStates();
      log(`Cleared indexes for folder ${folderUrl}`);
    },

    compactFolderIndexes(folderUrl: AutomergeUrl): void {
      const folder = folders.get(folderUrl);
      if (!folder || !folder.indexed) return;

      let compacted = 0;
      for (const [indexerId, oldHandle] of folder.indexHandles) {
        const oldDoc = oldHandle.doc();
        if (!oldDoc) continue;

        const newHandle = repo.create<IndexDoc>();
        newHandle.change((d: any) => {
          d["@patchwork"] = structuredClone(oldDoc["@patchwork"]) ?? { type: "patchwork:index-data" };
          d.indexerId = oldDoc.indexerId;
          d.indexerVersion = oldDoc.indexerVersion;
          d.heads = structuredClone(oldDoc.heads) ?? {};
          d.data = structuredClone(oldDoc.data) ?? {};
        });

        folder.handle.change((f: any) => {
          if (f["@patchwork"]?.indexes) {
            f["@patchwork"].indexes[indexerId] = newHandle.url;
          }
        });

        folder.indexHandles.set(indexerId, newHandle);

        const unsub = newHandle.on("change", () => {
          if (destroyed) return;
          scheduleRebuild();
        });
        cleanups.push(() => newHandle.off("change", unsub as any));

        compacted++;
      }

      rebuildAllStates();
      log(`Compacted ${compacted} index doc(s) for folder ${folderUrl}`);
    },

    repairAllIndexes(): { repaired: number; legacy: number; versionFixed: number } {
      let legacy = 0;
      let versionFixed = 0;

      for (const folder of folders.values()) {
        if (folder.hasLegacyFormat) {
          folder.handle.change((f: any) => {
            delete f.indexes;
            if (!f["@patchwork"]) f["@patchwork"] = {};
            if (!f["@patchwork"].indexes) {
              f["@patchwork"].indexes = { "@engine-version": ENGINE_VERSION };
            }
          });
          folder.hasLegacyFormat = false;
          legacy++;
        }

        if (folder.missingEngineVersion) {
          folder.handle.change((f: any) => {
            if (!f["@patchwork"]) f["@patchwork"] = {};
            if (!f["@patchwork"].indexes) f["@patchwork"].indexes = {};
            f["@patchwork"].indexes["@engine-version"] = ENGINE_VERSION;
          });
          folder.missingEngineVersion = false;
          versionFixed++;
        }
      }

      const repaired = legacy + versionFixed;
      log(`Repaired ${repaired} folders: ${legacy} legacy format, ${versionFixed} missing engine version`);
      return { repaired, legacy, versionFixed };
    },

    folderIndexStatus(folderUrl: AutomergeUrl): FolderIndexStatus | undefined {
      const info = folders.get(folderUrl);
      if (!info) return undefined;

      const indexerIds = Array.from(info.indexHandles.keys());
      const isStale = info.hasLegacyFormat || info.missingEngineVersion;

      return {
        indexed: info.indexed,
        hasLegacyFormat: info.hasLegacyFormat,
        missingEngineVersion: info.missingEngineVersion,
        indexerIds,
        state: isStale ? "stale" : "normal",
      };
    },

    stats(): EngineStats {
      const folderArr = Array.from(folders.values());
      return {
        folders: folders.size,
        indexedFolders: folderArr.filter((f) => f.indexed).length,
        malformedFolders: folderArr.filter((f) => f.hasLegacyFormat || f.missingEngineVersion).length,
        indexers: indexers.length,
        trackedDocs: reverseLookup.size,
      };
    },

    isIndexed(folderUrl: AutomergeUrl): boolean {
      return folders.get(folderUrl)?.indexed ?? false;
    },

    destroy(): void {
      destroyed = true;
      if (rebuildTimer) clearTimeout(rebuildTimer);
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
      folders.clear();
      reverseLookup.clear();
      indexers = [];
    },
  };

  return engine;
}
