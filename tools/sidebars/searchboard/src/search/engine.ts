import {
  type AutomergeUrl,
  type DocHandle,
  Repo,
} from "@automerge/automerge-repo";
import { MessageChannelNetworkAdapter } from "@automerge/automerge-repo-network-messagechannel";
import * as Automerge from "@automerge/automerge";
import { ImmutableString } from "@automerge/automerge";
import type { DocLink } from "@inkandswitch/patchwork-filesystem";
import {
  getRegistry,
  type LoadedPlugin,
} from "@inkandswitch/patchwork-plugins";
import { parseQuery } from "./query-parser.ts";
import type {
  Indexer,
  IndexDescription,
  IndexedFolderDoc,
  IndexDoc,
  HeadsEntry,
  DocMeta,
  ParsedQuery,
  SearchResult,
  SearchMatch,
  CompactStats,
  EngineStats,
  IndexerStats,
  IndexDocStats,
  FolderStatus,
  FailedIndex,
  InitProgress,
} from "./types.ts";

// ── Types & constants ──

const ENGINE_VERSION = 3;
const DOC_LOAD_TIMEOUT_MS = 30_000;
const REINDEX_BATCH_SIZE = 5;
const REINDEX_INTERVAL_MS = 30_000;

const log = (...args: unknown[]) =>
  console.log("[searchboard:engine]", ...args);
const warn = (...args: unknown[]) =>
  console.warn("[searchboard:engine]", ...args);

type IndexerEntry = {
  id: string;
  impl: Indexer<any, any>;
  state: any;
};

type PendingIndex = { indexerId: string; url: AutomergeUrl };

type FolderInfo = {
  url: AutomergeUrl;
  handle: DocHandle<IndexedFolderDoc>;
  indexHandles: Map<string, DocHandle<IndexDoc>>;
  pendingIndexes: PendingIndex[];
  indexed: boolean;
  failedIndexes: FailedIndex[];
};

// ── Utilities ──

const PW = "@patchwork" as const;

const fmt = (ms: number) => (ms / 1000).toFixed(2) + "s";
const fmtBytes = (b: number) =>
  b < 1024 ? `${b}B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)}KB` : `${(b / (1024 * 1024)).toFixed(1)}MB`;
const fmtNum = (n: number) =>
  n < 1000 ? String(n) : n < 1_000_000 ? `${(n / 1000).toFixed(1)}k` : `${(n / 1_000_000).toFixed(1)}M`;

function getIndexes(f: any): Record<string, any> | undefined {
  return f[PW]?.indexes;
}

function ensureIndexes(f: any): Record<string, any> {
  if (!f[PW]) f[PW] = {};
  if (!f[PW].indexes) f[PW].indexes = {};
  return f[PW].indexes;
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    const mc = new MessageChannel();
    mc.port1.onmessage = () => resolve();
    mc.port2.postMessage(undefined);
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out loading ${label} after ${ms}ms`)), ms),
    ),
  ]);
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
    stop: () => observer?.disconnect(),
    stats: () => ({ blocked, count }),
  };
}

function createWorkerRepo(): Repo | null {
  try {
    const getRepoChannel = (window as any).getRepoChannel as
      | (() => MessagePort)
      | undefined;
    if (!getRepoChannel) return null;
    const port = getRepoChannel();
    const workerRepo = new Repo({
      network: [new MessageChannelNetworkAdapter(port)],
      peerId: `searchboard-${Math.random().toString(36).slice(2)}` as any,
      enableRemoteHeadsGossiping: true,
    });
    return workerRepo;
  } catch {
    return null;
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dataUnchanged(oldVal: unknown, newVal: unknown): boolean {
  if (oldVal === newVal) return true;
  if (oldVal == null || newVal == null) return false;
  try {
    return JSON.stringify(oldVal) === JSON.stringify(newVal);
  } catch {
    return false;
  }
}



// ── Index document management ──

function shouldProceedWithIndexing(
  doc: Automerge.Doc<unknown>,
  headsEntry: HeadsEntry | undefined,
): boolean {
  // AUTOMERGE-FUTURE: shouldProceedWithIndexing requires the full materialized
  // document to call getHeads/hasHeads. A heads-only query on the DocHandle
  // (without full doc materialization) would make staleness checks much cheaper,
  // especially for the background reindex loop.
  if (!headsEntry) return true;
  const docHeads = Automerge.getHeads(doc);
  if (docHeads.every((h) => headsEntry.past[h])) return false;
  const storedCurrent = Object.keys(
    headsEntry.current,
  ) as unknown as Automerge.Heads;
  return Automerge.hasHeads(doc, storedCurrent);
}

function headsMatchCurrent(
  headsEntry: HeadsEntry | undefined,
  heads: string[],
): boolean {
  if (!headsEntry?.current) return false;
  const currentKeys = Object.keys(headsEntry.current);
  return (
    currentKeys.length === heads.length &&
    heads.every((h) => headsEntry.current[h])
  );
}

function applyHeadsUpdate(
  mutableHeads: any,
  docUrl: AutomergeUrl,
  heads: string[],
): void {
  if (!mutableHeads[docUrl]) mutableHeads[docUrl] = {};
  const entry = mutableHeads[docUrl];

  if (!entry.past) entry.past = {};
  // Merge old current into past (these are now historical)
  if (entry.current) {
    for (const h of Object.keys(entry.current)) {
      if (!entry.past[h]) entry.past[h] = true;
    }
  }
  // Record new heads in past too
  for (const h of heads) {
    if (!entry.past[h]) entry.past[h] = true;
  }

  // Replace current only if heads actually changed
  const currentKeys = entry.current ? Object.keys(entry.current) : [];
  const currentMatches =
    currentKeys.length === heads.length &&
    heads.every((h) => entry.current?.[h]);
  if (!currentMatches) {
    const newCurrent: Record<string, true> = {};
    for (const h of heads) newCurrent[h] = true;
    entry.current = newCurrent;
  }
}

function recordSeenHeads(
  mutableHeads: any,
  docUrl: AutomergeUrl,
  heads: string[],
): void {
  const entry = mutableHeads[docUrl];
  if (!entry) return;
  if (!entry.past) entry.past = {};
  for (const h of heads) entry.past[h] = true;
}

function getIndexDocStats(handle: DocHandle<IndexDoc>): CompactStats | null {
  const doc = handle.doc();
  if (!doc) return null;
  try {
    const amDoc = doc as Automerge.Doc<unknown>;
    const savedBytes = Automerge.save(amDoc).byteLength;
    const s = (Automerge as any).stats(amDoc);
    return { numOps: s?.numOps ?? 0, numChanges: s?.numChanges ?? 0, savedBytes };
  } catch {
    return null;
  }
}

// ── IndexEngine class ──

export class IndexEngine {
  private repo!: Repo;
  private readRepo!: Repo;
  private indexers: IndexerEntry[] = [];
  private folders = new Map<AutomergeUrl, FolderInfo>();
  private reverseLookup = new Map<AutomergeUrl, Set<AutomergeUrl>>();
  private cleanups: (() => void)[] = [];
  private destroyed = false;
  private rebuildTimer: ReturnType<typeof setTimeout> | undefined;

  private reindexTimer: ReturnType<typeof setTimeout> | undefined;
  private reindexAbort: AbortController | undefined;
  private reindexQueue: { folderUrl: AutomergeUrl; link: DocLink }[] = [];
  private reindexCursor = 0;

  readonly versionWarning: string | null = null;

  reindexLoop = {
    start: () => this.startReindexLoop(),
    stop: () => this.stopReindexLoop(),
    isRunning: () =>
      this.reindexTimer !== undefined ||
      (this.reindexAbort !== undefined && !this.reindexAbort.signal.aborted),
  };

  // ── Init / destroy ──

  async init(
    rootUrl: AutomergeUrl,
    repo: Repo,
    onProgress?: (p: InitProgress) => void,
  ): Promise<void> {
    this.repo = repo;
    const t0 = performance.now();
    const timings: Record<string, number> = {};
    const longTasks = observeLongTasks();

    try {
      let t = performance.now();
      await this.loadIndexerPlugins();
      timings.plugins = performance.now() - t;

      t = performance.now();
      const workerRepo = createWorkerRepo();
      this.readRepo = workerRepo ?? repo;
      timings.workerRepo = performance.now() - t;

      onProgress?.({ phase: "folders", loaded: 0, total: 0 });
      await yieldToMain();
      t = performance.now();
      await this.walkFolderTree(rootUrl, new Set());
      timings.walkFolders = performance.now() - t;

      if (this.destroyed) return;

      t = performance.now();
      await this.loadPendingIndexDocs((loaded, total) => {
        onProgress?.({ phase: "indexes", loaded, total });
      });
      timings.loadIndexDocs = performance.now() - t;

      if (this.destroyed) return;

      await yieldToMain();
      t = performance.now();
      this.rebuildAllStates();
      timings.rebuildStates = performance.now() - t;

      const elapsed = performance.now() - t0;
      const indexedCount = Array.from(this.folders.values()).filter(
        (f) => f.indexed,
      ).length;
      const lt = longTasks.stats();
      log(
        `Init: ${fmt(elapsed)}, ${this.folders.size} folders (${indexedCount} indexed), ` +
          `${this.indexers.length} indexers [${this.indexers.map((ix) => ix.id).join(", ")}], ${this.reverseLookup.size} docs | ` +
          `plugins=${fmt(timings.plugins)} folders=${fmt(timings.walkFolders)} indexes=${fmt(timings.loadIndexDocs)} rebuild=${fmt(timings.rebuildStates)} | ` +
          `long-tasks: ${fmt(lt.blocked)} (${lt.count})`,
      );
      this.logIndexSummary("Init");
    } catch (e) {
      warn("Init failed", e);
    } finally {
      longTasks.stop();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stopReindexLoop();
    if (this.rebuildTimer) clearTimeout(this.rebuildTimer);
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.folders.clear();
    this.reverseLookup.clear();
    this.indexers = [];
  }

  // ── Search ──

  async search(query: string | ParsedQuery): Promise<SearchResult[]> {
    const parsed = typeof query === "string" ? parseQuery(query) : query;
    const hasContent =
      parsed.terms.length > 0 ||
      parsed.phrases.length > 0 ||
      Object.keys(parsed.filters).length > 0;
    if (!hasContent) return [];

    let allowedDocs: Set<AutomergeUrl> | null = null;
    for (const ix of this.indexers) {
      if (!ix.impl.filter) continue;
      try {
        const filtered = ix.impl.filter(parsed, ix.state);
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

    const allResults: SearchResult[][] = await Promise.all(
      this.indexers.map((ix) =>
        ix.impl.search(parsed, ix.state, allowedDocs).catch((e) => {
          warn(`Indexer ${ix.id} search failed`, e);
          return [] as SearchResult[];
        }),
      ),
    );

    const merged = new Map<
      AutomergeUrl,
      { score: number; matches: SearchMatch[] }
    >();
    for (const results of allResults) {
      for (const result of results) {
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
  }

  describe(docUrl: AutomergeUrl): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const ix of this.indexers) {
      if (!ix.impl.describe) continue;
      const info = ix.impl.describe(ix.state, docUrl);
      if (info) Object.assign(result, info);
    }
    return result;
  }

  // ── Indexing pipeline ──

  async indexFolder(
    folderUrl: AutomergeUrl,
    opts?: {
      recursive?: boolean;
      onProgress?: (current: number, total: number) => void;
      signal?: AbortSignal;
    },
  ): Promise<void> {
    const t0 = performance.now();
    const signal = opts?.signal;
    const timings = { collect: 0, loadDocs: 0, index: 0, write: 0, sweep: 0, rebuild: 0 };
    let skippedDocs = 0;
    let failedDocs = 0;
    const longTasks = observeLongTasks();

    try {
      let t = performance.now();
      const allLinks = this.collectAllDocLinks(folderUrl, opts?.recursive ?? false);
      timings.collect = performance.now() - t;

      const total = allLinks.length;
      let current = 0;
      opts?.onProgress?.(current, total);

      const folderGroups = new Map<AutomergeUrl, DocLink[]>();
      for (const { folderUrl: fUrl, link } of allLinks) {
        let group = folderGroups.get(fUrl);
        if (!group) { group = []; folderGroups.set(fUrl, group); }
        group.push(link);
      }

      for (const [fUrl, links] of folderGroups) {
        const folderInfo = this.folders.get(fUrl);
        if (!folderInfo) {
          current += links.length;
          opts?.onProgress?.(current, total);
          continue;
        }

        this.ensureIndexHandles(folderInfo);

        for (const link of links) {
          if (this.destroyed || signal?.aborted) break;

          const result = await this.indexOneDoc(folderInfo, link, signal, timings);
          if (result === "skipped") skippedDocs++;
          else if (result === "failed") failedDocs++;

          current++;
          opts?.onProgress?.(current, total);
          await yieldToMain();
        }

        t = performance.now();
        this.sweepOrphans(folderInfo);
        timings.sweep += performance.now() - t;
      }

      t = performance.now();
      this.rebuildAllStates();
      timings.rebuild = performance.now() - t;

      this.autoCompactAfterIndexing();

      const elapsed = performance.now() - t0;
      const lt = longTasks.stats();
      log(
        `Reindex: ${fmt(elapsed)}, ${total} docs (${skippedDocs} skipped, ${failedDocs} failed) across ${folderGroups.size} folders | ` +
          `collect=${fmt(timings.collect)} load=${fmt(timings.loadDocs)} index=${fmt(timings.index)} write=${fmt(timings.write)} sweep=${fmt(timings.sweep)} rebuild=${fmt(timings.rebuild)} | ` +
          `long-tasks: ${fmt(lt.blocked)} (${lt.count})`,
      );
      this.logIndexSummary("Reindex");
    } finally {
      longTasks.stop();
    }
  }

  async indexDoc(docUrl: AutomergeUrl): Promise<void> {
    const folderUrls = this.reverseLookup.get(docUrl);
    if (!folderUrls || folderUrls.size === 0) return;

    for (const folderUrl of folderUrls) {
      const folderInfo = this.folders.get(folderUrl);
      if (!folderInfo?.indexed) continue;

      const folderDoc = folderInfo.handle.doc();
      if (!folderDoc?.docs) continue;

      const link = folderDoc.docs.find((l) => l.url === docUrl);
      if (!link) continue;

      await this.indexOneDoc(folderInfo, link);
    }
  }

  /**
   * Single unified function to index one document across all indexers.
   * Replaces the previously duplicated logic in indexFolder, indexDoc, and reindexTick.
   */
  private async indexOneDoc(
    folderInfo: FolderInfo,
    meta: DocMeta,
    signal?: AbortSignal,
    timings?: Record<string, number>,
  ): Promise<"indexed" | "skipped" | "failed"> {
    let t: number;

    let docHandle: DocHandle<unknown> | null = null;
    t = performance.now();
    try {
      docHandle = await withTimeout(this.repo.find(meta.url), DOC_LOAD_TIMEOUT_MS, meta.name);
    } catch (e) {
      warn(`Failed to load doc ${meta.name} (${meta.url})`, e);
    }
    if (timings) timings.loadDocs += performance.now() - t;

    if (!docHandle) return "failed";

    try {
      const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;
      if (!rawDoc) return "failed";

      const docHeads = Automerge.getHeads(rawDoc);
      let anyIndexed = false;

      for (const indexer of this.indexers) {
        if (signal?.aborted) break;

        const indexHandle = folderInfo.indexHandles.get(indexer.id);
        if (!indexHandle) continue;

        const indexDoc = indexHandle.doc();
        const headsEntry = (indexDoc?.heads as any)?.[meta.url] as HeadsEntry | undefined;

        if (!shouldProceedWithIndexing(rawDoc, headsEntry)) {
          if (headsEntry && !docHeads.every((h) => headsEntry.past[h])) {
            indexHandle.change((d: any) => {
              if (!d.heads) d.heads = {};
              recordSeenHeads(d.heads, meta.url, docHeads);
            });
          }
          continue;
        }

        try {
          t = performance.now();
          const data = await indexer.impl.extract(rawDoc, meta, signal);
          if (signal?.aborted) break;
          if (timings) timings.index += performance.now() - t;

          t = performance.now();
          let dataChanged = false;
          const existing = indexHandle.doc()?.data?.[meta.url];
          const unchanged = data === null || dataUnchanged(existing, data);
          const headsMatch = headsMatchCurrent(headsEntry, docHeads);

          if (unchanged && headsMatch) {
            if (timings) timings.write += performance.now() - t;
            continue;
          }

          indexHandle.change((d: any) => {
            if (!d.heads) d.heads = {};
            if (!d.data) d.data = {};
            if (data !== null && !unchanged) {
              if (d.data[meta.url] && indexer.impl.write) {
                indexer.impl.write(d.data[meta.url], data);
              } else {
                d.data[meta.url] = data;
              }
              dataChanged = true;
            }
            applyHeadsUpdate(d.heads, meta.url, docHeads);
          });
          if (timings) timings.write += performance.now() - t;

          if (dataChanged && indexer.state !== null) {
            indexer.state = indexer.impl.update(indexer.state, meta.url, data!);
          }
          anyIndexed = true;
        } catch (e) {
          warn(`Indexer ${indexer.id} failed on ${meta.name}`, e);
        }
      }

      return anyIndexed ? "indexed" : "skipped";
    } catch (e) {
      warn(`Doc processing failed: ${meta.name} (${meta.url})`, e);
      return "failed";
    }
  }

  // ── Index management ──

  clearAll(): void {
    for (const folder of this.folders.values()) {
      if (!folder.indexed) continue;
      folder.handle.change((f: any) => {
        const ix = getIndexes(f);
        if (ix) { for (const k of Object.keys(ix)) delete ix[k]; }
      });
      folder.indexHandles.clear();
      folder.indexed = false;
    }
    for (const indexer of this.indexers) indexer.state = null;
    log("Cleared all indexes");
  }

  clearFolder(folderUrl: AutomergeUrl): void {
    const folder = this.folders.get(folderUrl);
    if (!folder?.indexed) return;
    folder.handle.change((f: any) => {
      const ix = getIndexes(f);
      if (ix) { for (const k of Object.keys(ix)) delete ix[k]; }
    });
    folder.indexHandles.clear();
    folder.indexed = false;
    this.rebuildAllStates();
    log(`Cleared indexes for folder ${folderUrl}`);
  }

  compactFolder(folderUrl: AutomergeUrl): void {
    const folder = this.folders.get(folderUrl);
    if (!folder?.indexed) return;
    let compacted = 0;
    for (const [indexerId] of folder.indexHandles) {
      if (this.compactIndexDoc(folder, indexerId)) compacted++;
    }
    this.rebuildAllStates();
    log(`Compacted ${compacted} index doc(s) for folder ${folderUrl}`);
  }

  compactAll(): number {
    let compacted = 0;
    for (const folder of this.folders.values()) {
      if (!folder.indexed) continue;
      for (const [indexerId] of folder.indexHandles) {
        if (this.compactIndexDoc(folder, indexerId)) compacted++;
      }
    }
    if (compacted > 0) this.rebuildAllStates();
    log(`Compacted ${compacted} index doc(s) across all folders`);
    return compacted;
  }

  clearFailedIndex(folderUrl: AutomergeUrl, indexerId: string): void {
    const folder = this.folders.get(folderUrl);
    if (!folder) return;
    const failedIdx = folder.failedIndexes.findIndex((f) => f.indexerId === indexerId);
    if (failedIdx === -1) return;
    folder.handle.change((f: any) => {
      const ix = getIndexes(f);
      if (ix) delete ix[indexerId];
    });
    folder.failedIndexes.splice(failedIdx, 1);
    folder.indexHandles.delete(indexerId);
    log(`Cleared failed index ${indexerId} for folder ${folderUrl} — re-index to recreate`);
  }

  clearAllFailedIndexes(): number {
    let cleared = 0;
    for (const folder of this.folders.values()) {
      for (const fi of folder.failedIndexes) {
        folder.handle.change((f: any) => {
          const ix = getIndexes(f);
          if (ix) delete ix[fi.indexerId];
        });
        folder.indexHandles.delete(fi.indexerId);
        cleared++;
      }
      folder.failedIndexes = [];
    }
    if (cleared > 0) log(`Cleared ${cleared} failed index(es) across all folders`);
    return cleared;
  }

  // ── Stats & status ──

  stats(): EngineStats {
    const all = Array.from(this.folders.values());
    return {
      folders: this.folders.size,
      indexedFolders: all.filter((f) => f.indexed).length,
      unindexedFolders: all.filter((f) => !f.indexed).length,
      failedIndexCount: all.reduce((sum, f) => sum + f.failedIndexes.length, 0),
      indexers: this.indexers.length,
      trackedDocs: this.reverseLookup.size,
      perIndexer: this.gatherIndexerStats(),
    };
  }

  folderStatus(folderUrl: AutomergeUrl): FolderStatus | undefined {
    const info = this.folders.get(folderUrl);
    if (!info) return undefined;
    return {
      indexed: info.indexed,
      indexerIds: Array.from(info.indexHandles.keys()),
      failedIndexes: [...info.failedIndexes],
      state: info.failedIndexes.length > 0 ? "error" : "normal",
    };
  }

  // ── Background reindex loop ──

  private startReindexLoop(): void {
    if (this.reindexTimer || this.destroyed) return;
    this.reindexAbort = new AbortController();
    this.buildReindexQueue();
    log(`Reindex loop started: ${this.reindexQueue.length} docs in queue`);

    const scheduleNext = () => {
      if (this.destroyed) return;
      this.reindexTimer = setTimeout(async () => {
        this.reindexTimer = undefined;
        await this.reindexTick();
        scheduleNext();
      }, REINDEX_INTERVAL_MS);
    };
    scheduleNext();
  }

  private stopReindexLoop(): void {
    this.reindexAbort?.abort();
    this.reindexAbort = undefined;
    if (this.reindexTimer) {
      clearTimeout(this.reindexTimer);
      this.reindexTimer = undefined;
    }
  }

  private buildReindexQueue(): void {
    this.reindexQueue = [];
    for (const folder of this.folders.values()) {
      if (!folder.indexed) continue;
      const doc = folder.handle.doc();
      if (!doc?.docs) continue;
      for (const link of doc.docs) {
        if (link.type !== "folder") this.reindexQueue.push({ folderUrl: folder.url, link });
      }
    }
    shuffleArray(this.reindexQueue);
    this.reindexCursor = 0;
  }

  private async reindexTick(): Promise<void> {
    if (this.destroyed) return;

    if (this.reindexCursor >= this.reindexQueue.length) {
      this.buildReindexQueue();
      if (this.reindexQueue.length === 0) return;
    }

    const signal = this.reindexAbort?.signal;
    let processed = 0;

    while (this.reindexCursor < this.reindexQueue.length && processed < REINDEX_BATCH_SIZE) {
      if (this.destroyed || signal?.aborted) return;

      const { folderUrl, link } = this.reindexQueue[this.reindexCursor++];
      const folderInfo = this.folders.get(folderUrl);
      if (!folderInfo?.indexed) continue;

      const result = await this.indexOneDoc(folderInfo, link, signal);
      if (result === "indexed") processed++;
      await yieldToMain();
    }

    if (processed > 0) {
      log(`Reindex tick: processed ${processed} docs (cursor=${this.reindexCursor}/${this.reindexQueue.length})`);
    }
  }

  // ── Internal: plugin loading ──

  private async loadIndexerPlugins(): Promise<void> {
    const registry = getRegistry<IndexDescription>("patchwork:index");
    const plugins = registry.all();
    const loadedPlugins = await registry.loadAll(plugins);

    for (const plugin of loadedPlugins) {
      const loaded = plugin as LoadedPlugin<IndexDescription, Indexer<any, any>>;
      this.indexers.push({ id: loaded.id, impl: loaded.module, state: null });
    }

    const unsub = registry.on("registered", async (plugin) => {
      if (this.destroyed) return;
      try {
        const loaded = await registry.load(plugin.id);
        if (!loaded) return;
        const l = loaded as LoadedPlugin<IndexDescription, Indexer<any, any>>;
        if (this.indexers.some((ix) => ix.id === l.id)) return;
        this.indexers.push({ id: l.id, impl: l.module, state: null });
        this.scheduleRebuild();
      } catch (e) {
        warn("Failed to load late-arriving indexer", plugin.id, e);
      }
    });
    this.cleanups.push(unsub);
  }

  // ── Internal: state management ──

  private collectEntries(indexerId: string): Map<AutomergeUrl, unknown> {
    const entries = new Map<AutomergeUrl, unknown>();
    for (const folder of this.folders.values()) {
      const handle = folder.indexHandles.get(indexerId);
      if (!handle) continue;
      const doc = handle.doc();
      if (!doc?.data) continue;
      for (const [url, value] of Object.entries(doc.data)) {
        entries.set(url as AutomergeUrl, value);
      }
    }
    return entries;
  }

  private rebuildAllStates(): void {
    for (const indexer of this.indexers)
      indexer.state = indexer.impl.build(this.collectEntries(indexer.id));
  }

  private rebuildIndexer(indexerId: string): void {
    const indexer = this.indexers.find((ix) => ix.id === indexerId);
    if (indexer) indexer.state = indexer.impl.build(this.collectEntries(indexer.id));
  }

  private dirtyIndexers = new Set<string>();

  private scheduleRebuild(indexerId?: string): void {
    if (indexerId) this.dirtyIndexers.add(indexerId);
    if (this.rebuildTimer) return;
    this.rebuildTimer = setTimeout(() => {
      this.rebuildTimer = undefined;
      if (this.destroyed) return;
      if (this.dirtyIndexers.size > 0 && this.dirtyIndexers.size < this.indexers.length) {
        for (const id of this.dirtyIndexers) this.rebuildIndexer(id);
      } else {
        this.rebuildAllStates();
      }
      this.dirtyIndexers.clear();
    }, 500);
  }

  // AUTOMERGE-FUTURE: subscribeToHandle currently triggers a rebuild
  // on every change event. A lightweight heads-only notification API would let us
  // detect whether the change is relevant before doing expensive state re-hydration.
  private subscribeToHandle(handle: DocHandle<any>, indexerId?: string): void {
    const unsub = handle.on("change", () => {
      if (this.destroyed) return;
      this.scheduleRebuild(indexerId);
    });
    this.cleanups.push(() => handle.off("change", unsub as any));
  }

  // AUTOMERGE-FUTURE: subscribing to folder doc changes requires materializing
  // the full document to diff the docs list.
  private subscribeToFolderHandle(
    folderUrl: AutomergeUrl,
    handle: DocHandle<IndexedFolderDoc>,
  ): void {
    const unsub = handle.on("change", () => {
      if (this.destroyed) return;
      const doc = handle.doc();
      if (!doc?.docs) return;

      let changed = false;
      for (const link of doc.docs) {
        if (link.type === "folder") continue;
        if (this.addReverse(link.url, folderUrl)) changed = true;
      }
      if (changed) this.scheduleRebuild();
    });
    this.cleanups.push(() => handle.off("change", unsub as any));
  }

  // ── Internal: folder discovery ──

  private addReverse(docUrl: AutomergeUrl, folderUrl: AutomergeUrl): boolean {
    let set = this.reverseLookup.get(docUrl);
    if (!set) { set = new Set(); this.reverseLookup.set(docUrl, set); }
    if (set.has(folderUrl)) return false;
    set.add(folderUrl);
    return true;
  }

  private buildReverseLookup(folderUrl: AutomergeUrl, docs: DocLink[]): void {
    for (const link of docs) {
      if (link.type !== "folder") this.addReverse(link.url, folderUrl);
    }
  }

  private getEngineVersion(doc: IndexedFolderDoc): number | undefined {
    const v = getIndexes(doc)?.["@engine-version"];
    return typeof v === "number" ? v : undefined;
  }

  private async walkFolderTree(
    rootUrl: AutomergeUrl,
    visited: Set<AutomergeUrl>,
  ): Promise<void> {
    if (this.destroyed || visited.has(rootUrl)) return;
    visited.add(rootUrl);

    let handle: DocHandle<IndexedFolderDoc>;
    try {
      handle = await withTimeout(
        this.repo.find<IndexedFolderDoc>(rootUrl),
        DOC_LOAD_TIMEOUT_MS,
        `folder ${rootUrl}`,
      );
    } catch (e) {
      warn(`Folder ${rootUrl}: timed out or failed`, e);
      return;
    }

    if (this.destroyed) return;

    const doc = handle.doc();
    if (!doc?.docs) return;

    const folderInfo: FolderInfo = {
      url: rootUrl,
      handle,
      indexHandles: new Map(),
      pendingIndexes: [],
      indexed: false,
      failedIndexes: [],
    };
    this.folders.set(rootUrl, folderInfo);
    this.buildReverseLookup(rootUrl, doc.docs);
    this.subscribeToFolderHandle(rootUrl, handle);

    const indexes = getIndexes(doc);
    if (indexes && Object.keys(indexes).some((k) => k !== "@engine-version")) {
      const storedVersion = this.getEngineVersion(doc);

      if (storedVersion !== undefined && storedVersion > ENGINE_VERSION) {
        (this as any).versionWarning = `Indexes created by newer engine (v${storedVersion} > v${ENGINE_VERSION})`;
        log(`Folder ${rootUrl}: skipping — ${this.versionWarning}`);
      } else if (storedVersion !== undefined && storedVersion < ENGINE_VERSION) {
        log(`Folder ${rootUrl}: engine version ${storedVersion} < ${ENGINE_VERSION}, destroying old indexes`);
        handle.change((f: any) => {
          const ix = ensureIndexes(f);
          for (const k of Object.keys(ix)) delete ix[k];
          ix["@engine-version"] = ENGINE_VERSION;
        });
      } else {
        folderInfo.indexed = true;
        for (const [key, value] of Object.entries(indexes)) {
          if (key === "@engine-version") continue;
          if (!this.indexers.some((ix) => ix.id === key)) continue;
          folderInfo.pendingIndexes.push({ indexerId: key, url: String(value) as AutomergeUrl });
        }
      }
    }

    const subfolders = doc.docs.filter((l) => l.type === "folder");
    await Promise.all(subfolders.map((l) => this.walkFolderTree(l.url, visited)));
  }

  private collectAllDocLinks(
    rootUrl: AutomergeUrl,
    recursive: boolean,
    visited = new Set<AutomergeUrl>(),
  ): { folderUrl: AutomergeUrl; link: DocLink }[] {
    if (this.destroyed || visited.has(rootUrl)) return [];
    visited.add(rootUrl);

    const folder = this.folders.get(rootUrl);
    const doc = folder?.handle.doc();
    if (!doc?.docs) return [];

    const result: { folderUrl: AutomergeUrl; link: DocLink }[] = [];
    for (const link of doc.docs) {
      if (link.type === "folder") {
        if (recursive) result.push(...this.collectAllDocLinks(link.url, true, visited));
      } else {
        result.push({ folderUrl: rootUrl, link });
      }
    }
    return result;
  }

  // ── Internal: index doc loading ──

  private async loadPendingIndexDocs(
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<void> {
    const allPending: { folder: FolderInfo; pending: PendingIndex }[] = [];
    for (const folder of this.folders.values())
      for (const pending of folder.pendingIndexes)
        allPending.push({ folder, pending });

    const total = allPending.length;
    let loaded = 0;
    let failed = 0;
    let versionMismatch = 0;
    let slowest = 0;
    let slowestLabel = "";
    onProgress?.(loaded, total);

    const loadOne = async (entry: { folder: FolderInfo; pending: PendingIndex }): Promise<void> => {
      if (this.destroyed) return;
      const { folder, pending } = entry;

      const indexer = this.indexers.find((ix) => ix.id === pending.indexerId);
      if (!indexer) { loaded++; onProgress?.(loaded, total); return; }

      const t0 = performance.now();
      try {
        const indexHandle = await withTimeout(
          this.readRepo.find<IndexDoc>(pending.url), DOC_LOAD_TIMEOUT_MS, `index ${pending.indexerId}`,
        );
        if (this.destroyed) return;

        const elapsed = performance.now() - t0;
        if (elapsed > slowest) { slowest = elapsed; slowestLabel = `${pending.indexerId}@${folder.url.slice(-8)}`; }
        if (elapsed > 5000)
          warn(`  slow index doc: ${pending.indexerId} url=${pending.url} folder=${folder.url} took ${fmt(elapsed)}`);

        const indexDoc = indexHandle.doc();
        if (indexDoc?.indexerVersion !== indexer.impl.version) {
          log(`  ${pending.indexerId}: version mismatch (${indexDoc?.indexerVersion} != ${indexer.impl.version}), destroying`);
          folder.handle.change((f: any) => { const ix = getIndexes(f); if (ix) delete ix[pending.indexerId]; });
          versionMismatch++;
          loaded++;
          onProgress?.(loaded, total);
          return;
        }

        folder.indexHandles.set(pending.indexerId, indexHandle);
        this.subscribeToHandle(indexHandle, pending.indexerId);
      } catch (e) {
        failed++;
        folder.failedIndexes.push({
          indexerId: pending.indexerId,
          url: pending.url,
          error: e instanceof Error ? e.message : String(e),
        });
        warn(`  ${pending.indexerId}: failed to load index doc (url=${pending.url}, folder=${folder.url})`, e);
      }

      loaded++;
      onProgress?.(loaded, total);
    };

    await Promise.all(allPending.map(loadOne));

    if (total > 0)
      log(`  loadIndexDocs: ${total} total, ${failed} failed, ${versionMismatch} version-mismatch, slowest=${fmt(slowest)} (${slowestLabel})`);

    for (const folder of this.folders.values()) folder.pendingIndexes = [];
  }

  // ── Internal: indexing helpers ──

  private ensureIndexHandles(folderInfo: FolderInfo): void {
    for (const indexer of this.indexers) {
      if (folderInfo.indexHandles.has(indexer.id)) continue;

      const indexDocHandle = this.repo.create<IndexDoc>();
      indexDocHandle.change((d: any) => {
        d[PW] = { type: "patchwork:index-data" };
        d.indexerId = new ImmutableString(indexer.id);
        d.indexerVersion = indexer.impl.version;
        d.heads = {};
        d.data = {};
      });

      folderInfo.handle.change((f: any) => {
        const ix = ensureIndexes(f);
        ix["@engine-version"] = ENGINE_VERSION;
        ix[indexer.id] = new ImmutableString(indexDocHandle.url);
      });

      folderInfo.indexHandles.set(indexer.id, indexDocHandle);
      this.subscribeToHandle(indexDocHandle, indexer.id);
    }
    folderInfo.indexed = true;
  }

  private sweepOrphans(folderInfo: FolderInfo): void {
    const folderDoc = folderInfo.handle.doc();
    if (!folderDoc?.docs) return;

    const liveUrls = new Set(
      folderDoc.docs.filter((l) => l.type !== "folder").map((l) => l.url),
    );

    for (const indexer of this.indexers) {
      const indexHandle = folderInfo.indexHandles.get(indexer.id);
      if (!indexHandle) continue;
      const indexDoc = indexHandle.doc();
      if (!indexDoc?.heads) continue;

      const orphaned = Object.keys(indexDoc.heads).filter(
        (url) => !liveUrls.has(url as AutomergeUrl),
      );
      if (orphaned.length > 0) {
        indexHandle.change((d: any) => {
          for (const url of orphaned) { delete d.heads[url]; delete d.data[url]; }
        });
        if (indexer.state !== null) {
          for (const url of orphaned) {
            indexer.state = indexer.impl.update(indexer.state, url as AutomergeUrl, null);
          }
        }
      }
    }
  }

  private compactIndexDoc(folder: FolderInfo, indexerId: string): boolean {
    const oldHandle = folder.indexHandles.get(indexerId);
    if (!oldHandle) return false;
    const oldDoc = oldHandle.doc();
    if (!oldDoc) return false;

    const newHandle = this.repo.create<IndexDoc>();
    newHandle.change((d: any) => {
      for (const [key, value] of Object.entries(oldDoc)) d[key] = value;
    });

    folder.handle.change((f: any) => {
      const ix = getIndexes(f);
      if (ix) ix[indexerId] = new ImmutableString(newHandle.url);
    });

    folder.indexHandles.set(indexerId, newHandle);
    this.subscribeToHandle(newHandle, indexerId);
    return true;
  }

  private autoCompactAfterIndexing(): void {
    let compacted = 0;
    for (const folder of this.folders.values()) {
      if (!folder.indexed) continue;
      for (const indexer of this.indexers) {
        if (!indexer.impl.shouldCompact) continue;
        const handle = folder.indexHandles.get(indexer.id);
        if (!handle) continue;
        const stats = getIndexDocStats(handle);
        if (stats && indexer.impl.shouldCompact(stats)) {
          if (this.compactIndexDoc(folder, indexer.id)) {
            compacted++;
            log(`Auto-compacted ${indexer.id} for folder ${folder.url} (ops=${fmtNum(stats.numOps)} size=${fmtBytes(stats.savedBytes)})`);
          }
        }
      }
    }
    if (compacted > 0) this.rebuildAllStates();
  }

  // ── Internal: stats & logging ──

  private gatherIndexerStats(): IndexerStats[] {
    return this.indexers.map((ix) => {
      let docsIndexed = 0;
      let totalHeadsTracked = 0;
      let indexDocCount = 0;
      let totalSavedBytes = 0;
      let totalOps = 0;
      let totalChanges = 0;
      const perFolder: IndexDocStats[] = [];

      for (const folder of this.folders.values()) {
        const handle = folder.indexHandles.get(ix.id);
        if (!handle) continue;
        const doc = handle.doc();
        if (!doc) continue;

        indexDocCount++;
        const dataKeys = doc.data ? Object.keys(doc.data).length : 0;
        const headsKeys = doc.heads ? Object.keys(doc.heads).length : 0;
        docsIndexed += dataKeys;
        totalHeadsTracked += headsKeys;

        const s = getIndexDocStats(handle);
        perFolder.push({
          folderUrl: folder.url,
          docsIndexed: dataKeys,
          headsTracked: headsKeys,
          savedBytes: s?.savedBytes ?? 0,
          numOps: s?.numOps ?? 0,
          numChanges: s?.numChanges ?? 0,
        });
        totalSavedBytes += s?.savedBytes ?? 0;
        totalOps += s?.numOps ?? 0;
        totalChanges += s?.numChanges ?? 0;
      }

      return {
        id: ix.id, version: ix.impl.version,
        docsIndexed, totalHeadsTracked, indexDocCount,
        totalSavedBytes, totalOps, totalChanges, perFolder,
      };
    });
  }

  private logIndexSummary(label: string): void {
    console.table(this.gatherIndexerStats().map((s) => ({
      [`${label} indexer`]: `${s.id} v${s.version}`, docs: s.docsIndexed, heads: s.totalHeadsTracked,
      indexDocs: s.indexDocCount, saved: fmtBytes(s.totalSavedBytes),
      ops: fmtNum(s.totalOps), changes: fmtNum(s.totalChanges),
    })));
  }
}
