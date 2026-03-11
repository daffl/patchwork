import {
  type AutomergeUrl,
  type DocHandle,
  Repo,
} from "@automerge/automerge-repo";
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

// ── Logging ──

const log = (...args: unknown[]) =>
  console.log("[searchboard:engine]", ...args);
const warn = (...args: unknown[]) =>
  console.warn("[searchboard:engine]", ...args);

// ── Constants ──

const ENGINE_VERSION = 2;
const DOC_LOAD_TIMEOUT_MS = 30_000;

// ── Shared utilities ──

const fmt = (ms: number) => (ms / 1000).toFixed(2) + "s";

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    const mc = new MessageChannel();
    mc.port1.onmessage = () => resolve();
    mc.port2.postMessage(undefined);
  });
}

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

function observeLongTasks(): {
  stop(): void;
  stats(): { blocked: number; count: number };
} {
  let blocked = 0;
  let count = 0;
  let observer: PerformanceObserver | null = null;
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        blocked += entry.duration;
        count++;
      }
    });
    observer.observe({ type: "longtask", buffered: false });
  } catch {
    /* not supported */
  }
  return {
    stop() {
      observer?.disconnect();
    },
    stats() {
      return { blocked, count };
    },
  };
}

function createWorkerRepo(): Repo | null {
  try {
    const getRepoChannel = (window as any).getRepoChannel as
      | (() => MessagePort)
      | undefined;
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

// ── Types ──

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

export type IndexDocStats = {
  folderUrl: AutomergeUrl;
  docsIndexed: number;
  headsTracked: number;
  savedBytes: number;
  numOps: number;
  numChanges: number;
};

export type IndexerStats = {
  id: string;
  version: number;
  docsIndexed: number;
  totalHeadsTracked: number;
  indexDocCount: number;
  totalSavedBytes: number;
  totalOps: number;
  totalChanges: number;
  perFolder: IndexDocStats[];
};

export type EngineStats = {
  folders: number;
  indexedFolders: number;
  unindexedFolders: number;
  malformedFolders: number;
  indexers: number;
  trackedDocs: number;
  perIndexer: IndexerStats[];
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
  repairAllIndexes(): {
    repaired: number;
    legacy: number;
    versionFixed: number;
  };
  stats(): EngineStats;
  destroy(): void;
  isIndexed(folderUrl: AutomergeUrl): boolean;
  folderIndexStatus(folderUrl: AutomergeUrl): FolderIndexStatus | undefined;
  describe(docUrl: AutomergeUrl): Record<string, unknown>;
  versionWarning: string | null;
};

// ── Engine ──

export function createSearchEngine(): SearchEngine {
  let repo: Repo;
  let readRepo: Repo;
  let indexers: IndexerEntry[] = [];
  const folders = new Map<AutomergeUrl, FolderInfo>();
  const reverseLookup = new Map<AutomergeUrl, Set<AutomergeUrl>>();
  const cleanups: (() => void)[] = [];
  let destroyed = false;
  let versionWarning: string | null = null;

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
    heads: string[]
  ): void {
    const newCurrent: Record<string, true> = {};
    for (const h of heads) newCurrent[h] = true;

    const existing = mutableHeads[docUrl] as HeadsEntry | undefined;
    const newPast: Record<string, true> = {};
    if (existing?.past)
      for (const h of Object.keys(existing.past)) newPast[h] = true;
    if (existing?.current)
      for (const h of Object.keys(existing.current)) newPast[h] = true;
    for (const h of Object.keys(newCurrent)) newPast[h] = true;

    if (!mutableHeads[docUrl]) mutableHeads[docUrl] = {};
    mutableHeads[docUrl].current = newCurrent;
    mutableHeads[docUrl].past = newPast;
  }

  function recordSeenHeads(
    mutableHeads: any,
    docUrl: AutomergeUrl,
    heads: string[]
  ): void {
    const entry = mutableHeads[docUrl];
    if (!entry) return;
    if (!entry.past) entry.past = {};
    for (const h of heads) entry.past[h] = true;
  }

  // ── State management ──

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
    for (const indexer of indexers)
      indexer.state = indexer.impl.build(collectDataSections(indexer.id));
  }

  function gatherIndexerStats(): IndexerStats[] {
    return indexers.map((ix) => {
      let docsIndexed = 0;
      let totalHeadsTracked = 0;
      let indexDocCount = 0;
      let totalSavedBytes = 0;
      let totalOps = 0;
      let totalChanges = 0;
      const perFolder: IndexDocStats[] = [];

      for (const folder of folders.values()) {
        const handle = folder.indexHandles.get(ix.id);
        if (!handle) continue;
        const doc = handle.doc();
        if (!doc) continue;

        indexDocCount++;
        const dataKeys = doc.data ? Object.keys(doc.data).length : 0;
        const headsKeys = doc.heads ? Object.keys(doc.heads).length : 0;
        docsIndexed += dataKeys;
        totalHeadsTracked += headsKeys;

        let savedBytes = 0;
        let numOps = 0;
        let numChanges = 0;
        try {
          const amDoc = doc as Automerge.Doc<unknown>;
          savedBytes = Automerge.save(amDoc).byteLength;
          totalSavedBytes += savedBytes;
          const s = (Automerge as any).stats(amDoc);
          if (s) {
            numOps = s.numOps ?? 0;
            numChanges = s.numChanges ?? 0;
            totalOps += numOps;
            totalChanges += numChanges;
          }
        } catch {
          // doc might be in a bad state
        }

        perFolder.push({
          folderUrl: folder.url,
          docsIndexed: dataKeys,
          headsTracked: headsKeys,
          savedBytes,
          numOps,
          numChanges,
        });
      }

      return {
        id: ix.id,
        version: ix.impl.version,
        docsIndexed,
        totalHeadsTracked,
        indexDocCount,
        totalSavedBytes,
        totalOps,
        totalChanges,
        perFolder,
      };
    });
  }

  function fmtBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  }

  function fmtNum(n: number): string {
    if (n < 1000) return String(n);
    if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
    return `${(n / 1_000_000).toFixed(1)}M`;
  }

  function logIndexSummary(label: string): void {
    const allStats = gatherIndexerStats();
    const totalBytes = allStats.reduce((s, ix) => s + ix.totalSavedBytes, 0);
    const totalOps = allStats.reduce((s, ix) => s + ix.totalOps, 0);
    const totalChanges = allStats.reduce((s, ix) => s + ix.totalChanges, 0);

    log(
      `${label} index summary: ${fmtBytes(totalBytes)} saved, ${fmtNum(totalOps)} ops, ${fmtNum(totalChanges)} changes across ${allStats.length} indexers`
    );

    const summaryTable = allStats.map((s) => ({
      indexer: `${s.id} v${s.version}`,
      docs: s.docsIndexed,
      heads: s.totalHeadsTracked,
      indexDocs: s.indexDocCount,
      saved: fmtBytes(s.totalSavedBytes),
      ops: fmtNum(s.totalOps),
      changes: fmtNum(s.totalChanges),
    }));
    console.table(summaryTable);

    const TOP_N = 5;
    const allFolderRows = allStats.flatMap((s) =>
      s.perFolder.map((f) => ({ indexer: s.id, ...f }))
    );

    const bySize = [...allFolderRows]
      .sort((a, b) => b.savedBytes - a.savedBytes)
      .slice(0, TOP_N);
    const byOps = [...allFolderRows]
      .sort((a, b) => b.numOps - a.numOps)
      .slice(0, TOP_N);

    log(`Top ${TOP_N} index docs by size:`);
    console.table(
      bySize.map((f) => ({
        indexer: f.indexer,
        folder: f.folderUrl,
        docs: f.docsIndexed,
        heads: f.headsTracked,
        saved: fmtBytes(f.savedBytes),
        ops: fmtNum(f.numOps),
        changes: f.numChanges,
      }))
    );

    log(`Top ${TOP_N} index docs by ops:`);
    console.table(
      byOps.map((f) => ({
        indexer: f.indexer,
        folder: f.folderUrl,
        docs: f.docsIndexed,
        heads: f.headsTracked,
        saved: fmtBytes(f.savedBytes),
        ops: fmtNum(f.numOps),
        changes: f.numChanges,
      }))
    );
  }

  let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleRebuild(): void {
    if (rebuildTimer) return;
    rebuildTimer = setTimeout(() => {
      rebuildTimer = undefined;
      if (!destroyed) rebuildAllStates();
    }, 500);
  }

  function subscribeToHandle(handle: DocHandle<any>): void {
    const unsub = handle.on("change", () => {
      if (destroyed) return;
      scheduleRebuild();
    });
    cleanups.push(() => handle.off("change", unsub as any));
  }

  // ── Folder tree ──

  function buildReverseLookup(folderUrl: AutomergeUrl, docs: DocLink[]): void {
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

  function getEngineVersion(doc: IndexedFolderDoc): number | undefined {
    const v = doc["@patchwork"]?.indexes?.["@engine-version"];
    return typeof v === "number" ? v : undefined;
  }

  async function collectAllDocLinks(
    rootUrl: AutomergeUrl,
    recursive: boolean,
    visited = new Set<AutomergeUrl>()
  ): Promise<{ folderUrl: AutomergeUrl; link: DocLink }[]> {
    if (destroyed || visited.has(rootUrl)) return [];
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
    for (const link of doc.docs) {
      if (link.type === "folder") {
        if (recursive) {
          const sub = await collectAllDocLinks(link.url, true, visited);
          result.push(...sub);
        }
      } else {
        result.push({ folderUrl: rootUrl, link });
      }
    }
    return result;
  }

  async function walkFolderTree(
    rootUrl: AutomergeUrl,
    visited: Set<AutomergeUrl>
  ): Promise<void> {
    if (destroyed || visited.has(rootUrl)) return;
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
    if (!doc?.docs) {
      log(`Folder ${rootUrl}: no docs field, skipping`);
      return;
    }

    const rawDoc = doc as any;
    const hasLegacyFormat = !!(
      rawDoc.indexes &&
      typeof rawDoc.indexes === "object" &&
      !doc["@patchwork"]?.indexes
    );
    if (hasLegacyFormat)
      warn(`Folder ${rootUrl}: legacy index format detected`);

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
        versionWarning = `Indexes created by newer engine (v${storedVersion} > v${ENGINE_VERSION})`;
        log(`Folder ${rootUrl}: skipping — ${versionWarning}`);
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
          const indexer = indexers.find((ix) => ix.id === key);
          if (!indexer) continue;
          folderInfo.pendingIndexes.push({
            indexerId: key,
            url: value as AutomergeUrl,
          });
        }
      }
    }

    for (const link of doc.docs.filter((l) => l.type === "folder")) {
      if (destroyed) return;
      await walkFolderTree(link.url, visited);
    }
  }

  // ── Index doc loading ──

  const INDEX_LOAD_CONCURRENCY = 8;

  async function loadPendingIndexDocs(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const allPending: { folder: FolderInfo; pending: PendingIndex }[] = [];
    for (const folder of folders.values())
      for (const pending of folder.pendingIndexes)
        allPending.push({ folder, pending });

    const total = allPending.length;
    let loaded = 0;
    let failed = 0;
    let versionMismatch = 0;
    let slowest = 0;
    let slowestLabel = "";
    onProgress?.(loaded, total);

    async function loadOne(entry: {
      folder: FolderInfo;
      pending: PendingIndex;
    }): Promise<void> {
      if (destroyed) return;
      const { folder, pending } = entry;

      const indexer = indexers.find((ix) => ix.id === pending.indexerId);
      if (!indexer) {
        loaded++;
        onProgress?.(loaded, total);
        return;
      }

      const t0 = performance.now();
      try {
        const indexHandle = await withTimeout(
          readRepo.find<IndexDoc>(pending.url),
          DOC_LOAD_TIMEOUT_MS,
          `index ${pending.indexerId}`
        );
        if (destroyed) return;

        const elapsed = performance.now() - t0;
        if (elapsed > slowest) {
          slowest = elapsed;
          slowestLabel = `${pending.indexerId}@${folder.url.slice(-8)}`;
        }
        if (elapsed > 5000)
          warn(
            `  slow index doc: ${pending.indexerId} url=${pending.url} folder=${folder.url} took ${fmt(elapsed)}`
          );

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
        subscribeToHandle(indexHandle);
      } catch (e) {
        failed++;
        warn(
          `  ${pending.indexerId}: failed to load index doc (url=${pending.url}, folder=${folder.url})`,
          e
        );
      }

      loaded++;
      onProgress?.(loaded, total);
    }

    const inflight = new Set<Promise<void>>();
    for (const entry of allPending) {
      if (destroyed) break;
      const p = loadOne(entry).then(() => {
        inflight.delete(p);
      });
      inflight.add(p);
      if (inflight.size >= INDEX_LOAD_CONCURRENCY) await Promise.race(inflight);
    }
    await Promise.all(inflight);

    if (total > 0)
      log(
        `  loadIndexDocs: ${total} total, ${failed} failed, ${versionMismatch} version-mismatch, slowest=${fmt(slowest)} (${slowestLabel})`
      );

    for (const folder of folders.values()) folder.pendingIndexes = [];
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
      indexers.push({ id: loaded.id, impl: loaded.module, state: null });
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
        indexers.push({ id: l.id, impl: l.module, state: null });
        scheduleRebuild();
      } catch (e) {
        warn("Failed to load late-arriving indexer", plugin.id, e);
      }
    });
    cleanups.push(unsub);
  }

  // ── Indexing helpers ──

  function ensureIndexHandles(folderInfo: FolderInfo): void {
    for (const indexer of indexers) {
      if (folderInfo.indexHandles.has(indexer.id)) continue;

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
      subscribeToHandle(indexDocHandle);
    }
    folderInfo.indexed = true;
  }

  function sweepOrphans(folderInfo: FolderInfo): void {
    const folderDoc = folderInfo.handle.doc();
    if (!folderDoc?.docs) return;

    const liveUrls = new Set(
      folderDoc.docs.filter((l) => l.type !== "folder").map((l) => l.url)
    );

    for (const indexer of indexers) {
      const indexHandle = folderInfo.indexHandles.get(indexer.id);
      if (!indexHandle) continue;
      const indexDoc = indexHandle.doc();
      if (!indexDoc?.heads) continue;

      const orphaned = Object.keys(indexDoc.heads).filter(
        (url) => !liveUrls.has(url as AutomergeUrl)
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
      const longTasks = observeLongTasks();

      try {
        let t = performance.now();
        await loadIndexerPlugins();
        timings.plugins = performance.now() - t;
        log(
          `Loaded ${indexers.length} indexers: ${indexers.map((ix) => ix.id).join(", ")}`
        );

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
        engine.versionWarning = versionWarning;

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
        const lt = longTasks.stats();
        log(
          `\n══ Init Complete ══\n` +
            `  ${fmt(elapsed)} elapsed, repo=${workerRepo ? "worker" : "main-thread"}\n` +
            `  ${folders.size} folders (${indexedCount} indexed), ${indexers.length} indexers, ${reverseLookup.size} docs\n` +
            `  timings: plugins=${fmt(timings.plugins)} worker=${fmt(timings.workerRepo)} folders=${fmt(timings.walkFolders)} indexes=${fmt(timings.loadIndexDocs)} rebuild=${fmt(timings.rebuildStates)}\n` +
            `  main-thread blocking: ${fmt(lt.blocked)} across ${lt.count} long tasks`
        );
        logIndexSummary("Init");
      } catch (e) {
        warn("Init failed", e);
      } finally {
        longTasks.stop();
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
      for (const ix of indexers) {
        if (!ix.impl.filter) continue;
        try {
          const filtered = ix.impl.filter(query, ix.state);
          if (filtered === null) continue;
          if (allowedDocs === null) {
            allowedDocs = new Set(filtered);
          } else {
            for (const url of allowedDocs) {
              if (!filtered.has(url)) allowedDocs.delete(url);
            }
          }
        } catch (e) {
          warn(`Indexer ${ix.id} filter failed`, e);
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
      const timings = {
        collect: 0,
        loadDocs: 0,
        index: 0,
        write: 0,
        sweep: 0,
        rebuild: 0,
      };
      const perIndexer: Record<
        string,
        { index: number; write: number; docs: number }
      > = {};
      for (const ix of indexers)
        perIndexer[ix.id] = { index: 0, write: 0, docs: 0 };
      let skippedDocs = 0;
      let failedDocs = 0;
      const longTasks = observeLongTasks();

      try {
        let t = performance.now();
        const allLinks = await collectAllDocLinks(
          folderUrl,
          options?.recursive ?? false
        );
        timings.collect = performance.now() - t;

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

          ensureIndexHandles(folderInfo);

          for (const link of links) {
            if (destroyed) break;

            const docT0 = performance.now();

            let docHandle: DocHandle<unknown> | null = null;
            t = performance.now();
            try {
              docHandle = await withTimeout(
                repo.find(link.url),
                DOC_LOAD_TIMEOUT_MS,
                link.name
              );
            } catch (e) {
              warn(`Failed to load doc ${link.name} (${link.url})`, e);
            }
            timings.loadDocs += performance.now() - t;

            if (!docHandle) {
              failedDocs++;
              current++;
              options?.onProgress?.(current, total);
              await yieldToMain();
              continue;
            }

            const fi = folderInfo!;

            try {
              const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;
              if (!rawDoc) {
                failedDocs++;
                current++;
                options?.onProgress?.(current, total);
                await yieldToMain();
                continue;
              }

              const docHeads = Automerge.getHeads(rawDoc);

              for (const indexer of indexers) {
                const indexHandle = fi.indexHandles.get(indexer.id)!;
                const indexDoc = indexHandle.doc();
                const headsEntry = (indexDoc?.heads as any)?.[link.url] as
                  | HeadsEntry
                  | undefined;

                if (!shouldProceedWithIndexing(rawDoc, headsEntry)) {
                  skippedDocs++;
                  if (
                    headsEntry &&
                    !docHeads.every((h) => headsEntry.past[h])
                  ) {
                    indexHandle.change((d: any) => {
                      if (!d.heads) d.heads = {};
                      recordSeenHeads(d.heads, link.url, docHeads);
                    });
                  }
                  continue;
                }

                try {
                  t = performance.now();
                  const data = await indexer.impl.index(rawDoc, link);
                  const it = performance.now() - t;
                  timings.index += it;
                  perIndexer[indexer.id].index += it;
                  perIndexer[indexer.id].docs++;

                  t = performance.now();
                  indexHandle.change((d: any) => {
                    if (!d.heads) d.heads = {};
                    if (!d.data) d.data = {};
                    indexer.impl.writeData(d.data, link.url, data);
                    applyHeadsUpdate(d.heads, link.url, docHeads);
                  });
                  const wt = performance.now() - t;
                  timings.write += wt;
                  perIndexer[indexer.id].write += wt;
                } catch (e) {
                  warn(`Indexer ${indexer.id} failed on ${link.name}`, e);
                }
              }
            } catch (e) {
              warn(`Doc processing failed: ${link.name} (${link.url})`, e);
              failedDocs++;
            }

            const docElapsed = performance.now() - docT0;
            if (docElapsed > 2000)
              warn(
                `  slow doc: ${link.name} (${link.type}) url=${link.url} took ${fmt(docElapsed)}`
              );

            current++;
            options?.onProgress?.(current, total);
            await yieldToMain();
          }

          t = performance.now();
          sweepOrphans(folderInfo);
          timings.sweep += performance.now() - t;
        }

        t = performance.now();
        rebuildAllStates();
        timings.rebuild = performance.now() - t;

        const elapsed = performance.now() - t0;
        const lt = longTasks.stats();
        const ixLines = Object.entries(perIndexer)
          .map(
            ([id, s]) =>
              `    ${id}: index=${fmt(s.index)} write=${fmt(s.write)} (${s.docs} docs)`
          )
          .join("\n");
        log(
          `\n══ Reindex Complete ══\n` +
            `  ${fmt(elapsed)} elapsed, ${total} docs across ${folderGroups.size} folders\n` +
            `  ${skippedDocs} skipped, ${failedDocs} failed\n` +
            `  timings: collect=${fmt(timings.collect)} load=${fmt(timings.loadDocs)} index=${fmt(timings.index)} write=${fmt(timings.write)} sweep=${fmt(timings.sweep)} rebuild=${fmt(timings.rebuild)}\n` +
            `  per-indexer:\n${ixLines}\n` +
            `  main-thread blocking: ${fmt(lt.blocked)} across ${lt.count} long tasks`
        );
        logIndexSummary("Reindex");
      } finally {
        longTasks.stop();
      }
    },

    async indexDoc(docUrl: AutomergeUrl): Promise<void> {
      const folderUrls = reverseLookup.get(docUrl);
      if (!folderUrls || folderUrls.size === 0) return;

      for (const folderUrl of folderUrls) {
        const folderInfo = folders.get(folderUrl);
        if (!folderInfo?.indexed) continue;

        const folderDoc = folderInfo.handle.doc();
        if (!folderDoc?.docs) continue;

        const link = folderDoc.docs.find((l) => l.url === docUrl);
        if (!link) continue;

        try {
          const docHandle = await withTimeout(
            repo.find(link.url),
            DOC_LOAD_TIMEOUT_MS,
            link.name
          );
          const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;
          if (!rawDoc) continue;

          const docHeads = Automerge.getHeads(rawDoc);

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
                !docHeads.every((h) => headsEntry.past[h])
              ) {
                indexHandle.change((d: any) => {
                  if (!d.heads) d.heads = {};
                  recordSeenHeads(d.heads, docUrl, docHeads);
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
                applyHeadsUpdate(d.heads, docUrl, docHeads);
              });
              indexer.state = indexer.impl.update(indexer.state, docUrl, data);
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
          if (f["@patchwork"]?.indexes) f["@patchwork"].indexes = {};
        });
        folder.indexHandles.clear();
        folder.indexed = false;
      }
      for (const indexer of indexers) indexer.state = null;
      log("Cleared all indexes");
    },

    clearFolderIndexes(folderUrl: AutomergeUrl): void {
      const folder = folders.get(folderUrl);
      if (!folder?.indexed) return;
      folder.handle.change((f: any) => {
        if (f["@patchwork"]?.indexes) f["@patchwork"].indexes = {};
      });
      folder.indexHandles.clear();
      folder.indexed = false;
      rebuildAllStates();
      log(`Cleared indexes for folder ${folderUrl}`);
    },

    compactFolderIndexes(folderUrl: AutomergeUrl): void {
      const folder = folders.get(folderUrl);
      if (!folder?.indexed) return;

      let compacted = 0;
      for (const [indexerId, oldHandle] of folder.indexHandles) {
        const oldDoc = oldHandle.doc();
        if (!oldDoc) continue;

        const newHandle = repo.create<IndexDoc>();
        newHandle.change((d: any) => {
          d["@patchwork"] = structuredClone(oldDoc["@patchwork"]) ?? {
            type: "patchwork:index-data",
          };
          d.indexerId = oldDoc.indexerId;
          d.indexerVersion = oldDoc.indexerVersion;
          d.heads = structuredClone(oldDoc.heads) ?? {};
          d.data = structuredClone(oldDoc.data) ?? {};
        });

        folder.handle.change((f: any) => {
          if (f["@patchwork"]?.indexes)
            f["@patchwork"].indexes[indexerId] = newHandle.url;
        });

        folder.indexHandles.set(indexerId, newHandle);
        subscribeToHandle(newHandle);
        compacted++;
      }

      rebuildAllStates();
      log(`Compacted ${compacted} index doc(s) for folder ${folderUrl}`);
    },

    repairAllIndexes(): {
      repaired: number;
      legacy: number;
      versionFixed: number;
    } {
      let legacy = 0;
      let versionFixed = 0;

      for (const folder of folders.values()) {
        if (folder.hasLegacyFormat) {
          folder.handle.change((f: any) => {
            delete f.indexes;
            if (!f["@patchwork"]) f["@patchwork"] = {};
            if (!f["@patchwork"].indexes)
              f["@patchwork"].indexes = { "@engine-version": ENGINE_VERSION };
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
      log(
        `Repaired ${repaired} folders: ${legacy} legacy format, ${versionFixed} missing engine version`
      );
      return { repaired, legacy, versionFixed };
    },

    folderIndexStatus(folderUrl: AutomergeUrl): FolderIndexStatus | undefined {
      const info = folders.get(folderUrl);
      if (!info) return undefined;
      return {
        indexed: info.indexed,
        hasLegacyFormat: info.hasLegacyFormat,
        missingEngineVersion: info.missingEngineVersion,
        indexerIds: Array.from(info.indexHandles.keys()),
        state:
          info.hasLegacyFormat || info.missingEngineVersion
            ? "stale"
            : "normal",
      };
    },

    describe(docUrl: AutomergeUrl): Record<string, unknown> {
      const result: Record<string, unknown> = {};
      for (const ix of indexers) {
        if (!ix.impl.describe) continue;
        const info = ix.impl.describe(ix.state, docUrl);
        if (info) Object.assign(result, info);
      }
      return result;
    },

    stats(): EngineStats {
      const all = Array.from(folders.values());
      return {
        folders: folders.size,
        indexedFolders: all.filter((f) => f.indexed).length,
        unindexedFolders: all.filter((f) => !f.indexed).length,
        malformedFolders: all.filter(
          (f) => f.hasLegacyFormat || f.missingEngineVersion
        ).length,
        indexers: indexers.length,
        trackedDocs: reverseLookup.size,
        perIndexer: gatherIndexerStats(),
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
