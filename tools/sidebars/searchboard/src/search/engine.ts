import {
  type AutomergeUrl,
  type DocHandle,
  Repo,
} from "@automerge/automerge-repo";
import * as Automerge from "@automerge/automerge";
import { ImmutableString } from "@automerge/automerge";
import {
  getRegistry,
  type LoadedPlugin,
} from "@inkandswitch/patchwork-plugins";
import EventEmitter from "eventemitter3";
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
  EngineStats,
  IndexerStats,
  IndexDocStats,
  InitProgress,
} from "./types.ts";

// ── Constants ──

const ENGINE_VERSION = 4;
const DOC_LOAD_TIMEOUT_MS = 30_000;
const REINDEX_INTERVAL_MS = 30_000;
const COMPACT_OPS_THRESHOLD = 2_000_000;

const log = (...args: unknown[]) =>
  console.log("[searchboard:engine]", ...args);
const warn = (...args: unknown[]) =>
  console.warn("[searchboard:engine]", ...args);

// ── Internal types ──

type IndexerEntry = { id: string; impl: Indexer<any, any>; state: any };

type FolderInfo = {
  url: AutomergeUrl;
  handle: DocHandle<IndexedFolderDoc>;
  indexHandles: Map<string, DocHandle<IndexDoc>>;
  pendingIndexes: { indexerId: string; url: AutomergeUrl }[];
  indexed: boolean;
};

type ExtractCache = Map<string, unknown>;

// ── Utilities ──

const PW = "@patchwork" as const;

function getIndexes(f: any): Record<string, any> | undefined {
  return f[PW]?.indexes;
}

function ensureIndexes(f: any): Record<string, any> {
  if (!f[PW]) f[PW] = {};
  if (!f[PW].indexes) f[PW].indexes = {};
  return f[PW].indexes;
}

function yieldToMain(): Promise<void> {
  return new Promise((r) => {
    const mc = new MessageChannel();
    mc.port1.onmessage = () => r();
    mc.port2.postMessage(undefined);
  });
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error(`Timed out: ${label} (${ms}ms)`)), ms)
    ),
  ]);
}

function shuffleArray<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function isPlainObject(v: unknown): v is Record<string, any> {
  if (!v || typeof v !== "object") return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
}

function surgicalMerge(stored: any, fresh: Record<string, any>): void {
  for (const [k, v] of Object.entries(fresh)) {
    if (stored[k] !== v) stored[k] = v;
  }
  for (const k of Object.keys(stored)) {
    if (!(k in fresh)) delete stored[k];
  }
}

// ── Heads tracking ──

// AUTOMERGE-FUTURE: shouldProceedWithIndexing requires the full materialized
// document to call getHeads/hasHeads. A heads-only query on the DocHandle
// (without full doc materialization) would make staleness checks much cheaper,
// especially for the background reindex loop.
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
  if (!mutableHeads[docUrl]) mutableHeads[docUrl] = {};
  const entry = mutableHeads[docUrl];
  if (!entry.past) entry.past = {};
  if (entry.current) {
    for (const h of Object.keys(entry.current)) entry.past[h] = true;
  }
  for (const h of heads) entry.past[h] = true;
  const ck = entry.current ? Object.keys(entry.current) : [];
  if (ck.length !== heads.length || !heads.every((h) => entry.current?.[h])) {
    const nc: Record<string, true> = {};
    for (const h of heads) nc[h] = true;
    entry.current = nc;
  }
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

// ── IndexEngine ──

export interface EngineEvents {
  indexed: (docUrl: AutomergeUrl) => void;
  stateChanged: (indexerId: string) => void;
}

export class IndexEngine extends EventEmitter<EngineEvents> {
  private repo!: Repo;
  private indexers: IndexerEntry[] = [];
  private folders = new Map<AutomergeUrl, FolderInfo>();
  private reverseLookup = new Map<AutomergeUrl, Set<AutomergeUrl>>();
  private cleanups: (() => void)[] = [];
  private destroyed = false;
  private reindexTimer: ReturnType<typeof setTimeout> | undefined;
  private reindexRunning = false;

  readonly versionWarning: string | null = null;

  // ── Init / Destroy ──

  async init(
    rootUrl: AutomergeUrl,
    repo: Repo,
    onProgress?: (p: InitProgress) => void
  ): Promise<void> {
    this.repo = repo;
    const t0 = performance.now();

    try {
      await this.loadIndexerPlugins();
      onProgress?.({ phase: "folders", loaded: 0, total: 0 });
      await yieldToMain();
      await this.walkFolderTree(rootUrl, new Set());
      if (this.destroyed) return;

      await this.loadPendingIndexDocs((loaded, total) =>
        onProgress?.({ phase: "indexes", loaded, total })
      );
      if (this.destroyed) return;

      await yieldToMain();
      this.initAllStates();

      const indexed = [...this.folders.values()].filter(
        (f) => f.indexed
      ).length;
      log(
        `Init: ${((performance.now() - t0) / 1000).toFixed(2)}s, ` +
          `${this.folders.size} folders (${indexed} indexed), ` +
          `${this.indexers.length} indexers, ${this.reverseLookup.size} docs`
      );
      this.logStats();
    } catch (e) {
      warn("Init failed", e);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.reindexLoop.stop();
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    this.folders.clear();
    this.reverseLookup.clear();
    this.indexers = [];
    this.removeAllListeners();
  }

  // ── Search ──

  async search(query: string | ParsedQuery): Promise<SearchResult[]> {
    const parsed = typeof query === "string" ? parseQuery(query) : query;
    if (!parsed.terms.length && !Object.keys(parsed.filters).length) return [];

    let urlSet: Set<AutomergeUrl> | null = null;
    for (const ix of this.indexers) {
      if (!ix.impl.filter || !ix.state) continue;
      try {
        const s = ix.impl.filter(parsed, ix.state);
        if (s === null) continue;
        if (urlSet === null) urlSet = new Set(s);
        else for (const u of urlSet) if (!s.has(u)) urlSet.delete(u);
      } catch (e) {
        warn(`Filter failed: ${ix.id}`, e);
      }
    }

    const allResults = await Promise.all(
      this.indexers
        .filter((ix) => ix.impl.query && ix.state)
        .map((ix) =>
          ix.impl.query!(parsed, ix.state, urlSet).catch((e) => {
            warn(`Query failed: ${ix.id}`, e);
            return [] as SearchResult[];
          })
        )
    );

    const merged = new Map<AutomergeUrl, number>();
    for (const results of allResults) {
      for (const r of results) {
        merged.set(r.docUrl, (merged.get(r.docUrl) ?? 0) + r.score);
      }
    }

    return [...merged.entries()]
      .map(([docUrl, score]) => ({ docUrl, score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);
  }

  // ── Stored data access (replaces describe) ──

  stored(indexerId: string, docUrl: AutomergeUrl): unknown {
    const fUrls = this.reverseLookup.get(docUrl);
    if (!fUrls) return undefined;
    for (const fUrl of fUrls) {
      const handle = this.folders.get(fUrl)?.indexHandles.get(indexerId);
      const val = handle?.doc()?.data?.[docUrl];
      if (val !== undefined) return val;
    }
    return undefined;
  }

  // ── State access (for graph tool etc) ──

  getState<S>(indexerId: string): S | null {
    return (this.indexers.find((ix) => ix.id === indexerId)?.state ??
      null) as S | null;
  }

  // ── Stats ──

  stats(): EngineStats {
    const all = [...this.folders.values()];
    return {
      folders: this.folders.size,
      indexedFolders: all.filter((f) => f.indexed).length,
      unindexedFolders: all.filter((f) => !f.indexed).length,
      indexers: this.indexers.length,
      trackedDocs: this.reverseLookup.size,
      perIndexer: this.indexers.map((ix) => this.gatherIndexerStat(ix)),
    };
  }

  logStats(): void {
    const s = this.stats();
    log(
      `${s.folders} folders (${s.indexedFolders} indexed), ` +
        `${s.trackedDocs} tracked docs, ${s.indexers} indexers`
    );
    const rows = s.perIndexer.map((ix) => ({
      indexer: ix.id,
      version: ix.version,
      docs: ix.docsIndexed,
      heads: ix.totalHeadsTracked,
      "index docs": ix.indexDocCount,
      size: formatBytes(ix.totalSavedBytes),
      ops: ix.totalOps,
      changes: ix.totalChanges,
    }));
    console.table(rows);
  }

  // ── Indexing ──

  async indexFolder(
    folderUrl: AutomergeUrl,
    opts?: {
      recursive?: boolean;
      onProgress?: (current: number, total: number) => void;
    }
  ): Promise<void> {
    const links = this.collectDocLinks(folderUrl, opts?.recursive ?? false);
    const total = links.length;
    let current = 0;
    opts?.onProgress?.(0, total);

    const cache: ExtractCache = new Map();
    const byFolder = new Map<AutomergeUrl, DocMeta[]>();
    for (const { folderUrl: fu, meta } of links) {
      let g = byFolder.get(fu);
      if (!g) {
        g = [];
        byFolder.set(fu, g);
      }
      g.push(meta);
    }

    for (const [fu, metas] of byFolder) {
      const fi = this.folders.get(fu);
      if (!fi) {
        current += metas.length;
        opts?.onProgress?.(current, total);
        continue;
      }
      this.ensureIndexHandles(fi);

      for (const meta of metas) {
        if (this.destroyed) return;
        await this.indexOneDoc(fi, meta, cache);
        current++;
        opts?.onProgress?.(current, total);
        await yieldToMain();
      }
      this.sweepOrphans(fi);
    }

    this.autoCompact();
  }

  async indexDoc(docUrl: AutomergeUrl): Promise<void> {
    const fUrls = this.reverseLookup.get(docUrl);
    if (!fUrls) return;
    for (const fUrl of fUrls) {
      const fi = this.folders.get(fUrl);
      if (!fi?.indexed) continue;
      const doc = fi.handle.doc();
      const link = doc?.docs?.find((l: any) => l.url === docUrl);
      if (link) await this.indexOneDoc(fi, link);
    }
  }

  // ── Index management ──

  compactAll(): number {
    let n = 0;
    for (const fi of this.folders.values()) {
      if (!fi.indexed) continue;
      for (const [id, handle] of fi.indexHandles) {
        const s = this.getDocStats(handle);
        if (
          s &&
          s.numOps > COMPACT_OPS_THRESHOLD &&
          this.compactIndexDoc(fi, id)
        )
          n++;
      }
    }
    if (n > 0) this.initAllStates();
    log(`Compacted ${n} index doc(s)`);
    return n;
  }

  clearAll(): void {
    for (const fi of this.folders.values()) {
      if (!fi.indexed) continue;
      fi.handle.change((f: any) => {
        const ix = getIndexes(f);
        if (ix) for (const k of Object.keys(ix)) delete ix[k];
      });
      fi.indexHandles.clear();
      fi.indexed = false;
    }
    for (const ix of this.indexers) {
      ix.state = ix.impl.init ? ix.impl.init() : null;
    }
    log("Cleared all indexes");
  }

  async reindexAll(opts?: {
    indexerId?: string;
    onProgress?: (current: number, total: number) => void;
  }): Promise<void> {
    const folders = [...this.folders.values()].filter((f) => f.indexed);
    const allLinks: { fi: FolderInfo; meta: DocMeta }[] = [];
    for (const fi of folders) {
      const links = this.collectDocLinks(fi.url, false);
      for (const l of links) {
        const folderFi = this.folders.get(l.folderUrl);
        if (folderFi) allLinks.push({ fi: folderFi, meta: l.meta });
      }
    }

    const total = allLinks.length;
    let current = 0;
    opts?.onProgress?.(0, total);
    const cache: ExtractCache = new Map();

    for (const { fi, meta } of allLinks) {
      if (this.destroyed) return;
      this.ensureIndexHandles(fi);
      await this.indexOneDoc(fi, meta, cache, opts?.indexerId);
      current++;
      opts?.onProgress?.(current, total);
      await yieldToMain();
    }
    log(`reindexAll done (${opts?.indexerId ?? "all"}, ${total} docs)`);
    this.logStats();
  }

  // ── Reindex loop (pausable, for debugging) ──

  reindexLoop = {
    start: () => this.startReindexLoop(),
    stop: () => this.stopReindexLoop(),
    isRunning: () => this.reindexRunning,
  };

  private startReindexLoop(): void {
    if (this.reindexRunning || this.destroyed) return;
    this.reindexRunning = true;
    log("Reindex loop started");
    this.scheduleReindexTick();
  }

  private stopReindexLoop(): void {
    this.reindexRunning = false;
    if (this.reindexTimer) {
      clearTimeout(this.reindexTimer);
      this.reindexTimer = undefined;
    }
  }

  private scheduleReindexTick(): void {
    if (!this.reindexRunning || this.destroyed) return;
    this.reindexTimer = setTimeout(async () => {
      this.reindexTimer = undefined;
      if (!this.reindexRunning || this.destroyed) return;

      const folders = shuffleArray(
        [...this.folders.values()].filter((f) => f.indexed)
      );
      for (const fi of folders) {
        if (!this.reindexRunning || this.destroyed) return;
        await this.indexFolder(fi.url);
      }

      this.scheduleReindexTick();
    }, REINDEX_INTERVAL_MS);
  }

  // ── Internal: plugin loading ──

  private async loadIndexerPlugins(): Promise<void> {
    const registry = getRegistry<IndexDescription>("patchwork:index");
    const plugins = registry.all();
    const loaded = await registry.loadAll(plugins);

    for (const p of loaded) {
      const l = p as LoadedPlugin<IndexDescription, Indexer<any, any>>;
      this.indexers.push({
        id: l.id,
        impl: l.module,
        state: l.module.init ? l.module.init() : null,
      });
    }

    const unsub = registry.on("registered", async (plugin) => {
      if (this.destroyed) return;
      try {
        const l = await registry.load(plugin.id);
        if (!l || this.indexers.some((ix) => ix.id === l.id)) return;
        const loaded = l as LoadedPlugin<IndexDescription, Indexer<any, any>>;
        this.indexers.push({
          id: loaded.id,
          impl: loaded.module,
          state: loaded.module.init ? loaded.module.init() : null,
        });
      } catch (e) {
        warn("Failed to load late indexer", plugin.id, e);
      }
    });
    this.cleanups.push(unsub);
  }

  // ── Internal: folder discovery ──

  private addReverse(docUrl: AutomergeUrl, folderUrl: AutomergeUrl): boolean {
    let set = this.reverseLookup.get(docUrl);
    if (!set) {
      set = new Set();
      this.reverseLookup.set(docUrl, set);
    }
    if (set.has(folderUrl)) return false;
    set.add(folderUrl);
    return true;
  }

  private async walkFolderTree(
    rootUrl: AutomergeUrl,
    visited: Set<AutomergeUrl>
  ): Promise<void> {
    if (this.destroyed || visited.has(rootUrl)) return;
    visited.add(rootUrl);

    let handle: DocHandle<IndexedFolderDoc>;
    try {
      handle = await withTimeout(
        this.repo.find<IndexedFolderDoc>(rootUrl),
        DOC_LOAD_TIMEOUT_MS,
        `folder ${rootUrl}`
      );
    } catch (e) {
      warn(`Folder ${rootUrl}: failed`, e);
      return;
    }

    if (this.destroyed) return;
    const doc = handle.doc();
    if (!doc?.docs) return;

    const fi: FolderInfo = {
      url: rootUrl,
      handle,
      indexHandles: new Map(),
      pendingIndexes: [],
      indexed: false,
    };
    this.folders.set(rootUrl, fi);

    for (const link of doc.docs) {
      if (link.type !== "folder") this.addReverse(link.url, rootUrl);
    }

    // AUTOMERGE-FUTURE: subscribing to folder doc changes requires materializing
    // the full document to diff the docs list. A lightweight change notification
    // (e.g. heads-only) would make discovery cheaper.
    const unsub = handle.on("change", () => {
      if (this.destroyed) return;
      const d = handle.doc();
      if (!d?.docs) return;
      for (const link of d.docs) {
        if (link.type !== "folder") this.addReverse(link.url, rootUrl);
      }
    });
    this.cleanups.push(() => handle.off("change", unsub as any));

    const indexes = getIndexes(doc);
    if (indexes && Object.keys(indexes).some((k) => k !== "@engine-version")) {
      const sv = indexes["@engine-version"];
      const storedVersion = typeof sv === "number" ? sv : undefined;

      if (storedVersion !== undefined && storedVersion > ENGINE_VERSION) {
        (this as any).versionWarning =
          `Indexes created by newer engine (v${storedVersion} > v${ENGINE_VERSION})`;
        log(`Folder ${rootUrl}: skipping — ${this.versionWarning}`);
      } else if (
        storedVersion !== undefined &&
        storedVersion < ENGINE_VERSION
      ) {
        log(
          `Folder ${rootUrl}: engine v${storedVersion} < v${ENGINE_VERSION}, destroying old indexes`
        );
        handle.change((f: any) => {
          const ix = ensureIndexes(f);
          for (const k of Object.keys(ix)) delete ix[k];
          ix["@engine-version"] = ENGINE_VERSION;
        });
      } else {
        fi.indexed = true;
        for (const [key, value] of Object.entries(indexes)) {
          if (key === "@engine-version") continue;
          if (!this.indexers.some((ix) => ix.id === key)) continue;
          fi.pendingIndexes.push({
            indexerId: key,
            url: String(value) as AutomergeUrl,
          });
        }
      }
    }

    const subfolders = doc.docs.filter((l) => l.type === "folder");
    await Promise.all(
      subfolders.map((l) => this.walkFolderTree(l.url, visited))
    );
  }

  // ── Internal: index doc loading ──

  private async loadPendingIndexDocs(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const pending: {
      fi: FolderInfo;
      indexerId: string;
      url: AutomergeUrl;
    }[] = [];
    for (const fi of this.folders.values())
      for (const p of fi.pendingIndexes)
        pending.push({ fi, indexerId: p.indexerId, url: p.url });

    const total = pending.length;
    let loaded = 0;
    onProgress?.(0, total);

    await Promise.all(
      pending.map(async ({ fi, indexerId, url }) => {
        if (this.destroyed) return;
        const ix = this.indexers.find((i) => i.id === indexerId);
        if (!ix) {
          loaded++;
          onProgress?.(loaded, total);
          return;
        }

        try {
          const h = await withTimeout(
            this.repo.find<IndexDoc>(url),
            DOC_LOAD_TIMEOUT_MS,
            `index ${indexerId}`
          );
          if (this.destroyed) return;

          const doc = h.doc();
          if (doc?.indexerVersion !== ix.impl.version) {
            log(
              `  ${indexerId}: version mismatch (${doc?.indexerVersion} != ${ix.impl.version}), destroying`
            );
            fi.handle.change((f: any) => {
              const indexes = getIndexes(f);
              if (indexes) delete indexes[indexerId];
            });
          } else {
            fi.indexHandles.set(indexerId, h);
          }
        } catch (e) {
          warn(`  ${indexerId}: failed to load index doc`, e);
        }

        loaded++;
        onProgress?.(loaded, total);
      })
    );

    for (const fi of this.folders.values()) fi.pendingIndexes = [];
  }

  // ── Internal: state initialization ──

  private initAllStates(): void {
    for (const ix of this.indexers) {
      if (!ix.impl.init) {
        ix.state = null;
        continue;
      }
      let state = ix.impl.init();
      for (const fi of this.folders.values()) {
        const handle = fi.indexHandles.get(ix.id);
        const doc = handle?.doc();
        if (!doc?.data) continue;
        for (const [url, value] of Object.entries(doc.data)) {
          if (ix.impl.apply)
            state = ix.impl.apply(state, url as AutomergeUrl, value);
        }
      }
      ix.state = state;
    }
  }

  // ── Internal: index doc creation ──

  private ensureIndexHandles(fi: FolderInfo): void {
    for (const ix of this.indexers) {
      if (fi.indexHandles.has(ix.id)) continue;

      const h = this.repo.create<IndexDoc>();
      h.change((d: any) => {
        d[PW] = { type: "patchwork:index-data" };
        d.indexerId = new ImmutableString(ix.id);
        d.indexerVersion = ix.impl.version;
        d.heads = {};
        d.data = {};
      });

      fi.handle.change((f: any) => {
        const indexes = ensureIndexes(f);
        indexes["@engine-version"] = ENGINE_VERSION;
        indexes[ix.id] = new ImmutableString(h.url);
      });

      fi.indexHandles.set(ix.id, h);
    }
    fi.indexed = true;
  }

  // ── Internal: doc link collection ──

  private collectDocLinks(
    rootUrl: AutomergeUrl,
    recursive: boolean,
    visited = new Set<AutomergeUrl>()
  ): { folderUrl: AutomergeUrl; meta: DocMeta }[] {
    if (this.destroyed || visited.has(rootUrl)) return [];
    visited.add(rootUrl);

    const fi = this.folders.get(rootUrl);
    const doc = fi?.handle.doc();
    if (!doc?.docs) return [];

    const result: { folderUrl: AutomergeUrl; meta: DocMeta }[] = [];
    for (const link of doc.docs) {
      if (link.type === "folder") {
        if (recursive)
          result.push(...this.collectDocLinks(link.url, true, visited));
      } else {
        result.push({ folderUrl: rootUrl, meta: link });
      }
    }
    return result;
  }

  // ── Internal: core indexing ──

  private async indexOneDoc(
    fi: FolderInfo,
    meta: DocMeta,
    cache?: ExtractCache,
    onlyIndexerId?: string,
  ): Promise<void> {
    let docHandle: DocHandle<unknown>;
    try {
      docHandle = await withTimeout(
        this.repo.find(meta.url),
        DOC_LOAD_TIMEOUT_MS,
        meta.name
      );
    } catch (e) {
      warn(`Failed to load doc ${meta.name} (${meta.url})`, e);
      return;
    }

    const rawDoc = docHandle.doc() as Automerge.Doc<unknown>;
    if (!rawDoc) return;

    const docHeads = Automerge.getHeads(rawDoc);
    let anyIndexed = false;

    const targetIndexers = onlyIndexerId
      ? this.indexers.filter((ix) => ix.id === onlyIndexerId)
      : this.indexers;

    for (const ix of targetIndexers) {
      const indexHandle = fi.indexHandles.get(ix.id);
      if (!indexHandle) continue;

      const indexDoc = indexHandle.doc();
      const headsEntry = (indexDoc?.heads as any)?.[meta.url] as
        | HeadsEntry
        | undefined;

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
        const ck = cache ? `${meta.url}\0${ix.id}` : "";
        let data: unknown;
        if (cache && cache.has(ck)) {
          data = cache.get(ck);
        } else {
          data = await ix.impl.extract(rawDoc, meta);
          if (cache) cache.set(ck, data);
        }

        indexHandle.change((d: any) => {
          if (!d.heads) d.heads = {};
          if (!d.data) d.data = {};

          if (data !== null) {
            const stored = d.data[meta.url];
            if (ix.impl.persist && stored) {
              ix.impl.persist(stored, data);
            } else if (stored && isPlainObject(data)) {
              surgicalMerge(stored, data);
            } else {
              d.data[meta.url] = data;
            }
          } else if (d.data[meta.url] !== undefined) {
            delete d.data[meta.url];
          }

          applyHeadsUpdate(d.heads, meta.url, docHeads);
        });

        if (ix.impl.apply && ix.state !== null) {
          ix.state = ix.impl.apply(ix.state, meta.url, data as any);
          this.emit("stateChanged", ix.id);
        }
        anyIndexed = true;
      } catch (e) {
        warn(`Indexer ${ix.id} failed on ${meta.name}`, e);
      }
    }

    if (anyIndexed) this.emit("indexed", meta.url);
  }

  // ── Internal: orphan cleanup ──

  private sweepOrphans(fi: FolderInfo): void {
    const doc = fi.handle.doc();
    if (!doc?.docs) return;

    const liveUrls = new Set(
      doc.docs.filter((l) => l.type !== "folder").map((l) => l.url)
    );

    for (const ix of this.indexers) {
      const handle = fi.indexHandles.get(ix.id);
      const indexDoc = handle?.doc();
      if (!indexDoc?.heads) continue;

      const orphaned = Object.keys(indexDoc.heads).filter(
        (u) => !liveUrls.has(u as AutomergeUrl)
      );
      if (orphaned.length === 0) continue;

      handle!.change((d: any) => {
        for (const u of orphaned) {
          delete d.heads[u];
          delete d.data[u];
        }
      });

      for (const u of orphaned) {
        const url = u as AutomergeUrl;
        const set = this.reverseLookup.get(url);
        if (set) {
          set.delete(fi.url);
          if (set.size === 0) this.reverseLookup.delete(url);
        }
        if (
          !this.reverseLookup.has(url) &&
          ix.impl.apply &&
          ix.state !== null
        ) {
          ix.state = ix.impl.apply(ix.state, url, null);
          this.emit("stateChanged", ix.id);
        }
      }
    }
  }

  // ── Internal: compaction ──

  private compactIndexDoc(fi: FolderInfo, indexerId: string): boolean {
    const old = fi.indexHandles.get(indexerId);
    const oldDoc = old?.doc();
    if (!oldDoc) return false;

    const h = this.repo.create<IndexDoc>();
    h.change((d: any) => {
      for (const [k, v] of Object.entries(oldDoc)) d[k] = v;
    });

    fi.handle.change((f: any) => {
      const ix = getIndexes(f);
      if (ix) ix[indexerId] = new ImmutableString(h.url);
    });

    fi.indexHandles.set(indexerId, h);
    return true;
  }

  private autoCompact(): void {
    let n = 0;
    for (const fi of this.folders.values()) {
      if (!fi.indexed) continue;
      for (const [id, handle] of fi.indexHandles) {
        const s = this.getDocStats(handle);
        if (
          s &&
          s.numOps > COMPACT_OPS_THRESHOLD &&
          this.compactIndexDoc(fi, id)
        ) {
          n++;
          log(`Auto-compacted ${id} for folder ${fi.url}`);
        }
      }
    }
    if (n > 0) this.initAllStates();
  }

  private getDocStats(
    handle: DocHandle<IndexDoc>
  ): { numOps: number; savedBytes: number; numChanges: number } | null {
    const doc = handle.doc();
    if (!doc) return null;
    try {
      const amDoc = doc as Automerge.Doc<unknown>;
      const savedBytes = Automerge.save(amDoc).byteLength;
      const s = (Automerge as any).stats(amDoc);
      return {
        numOps: s?.numOps ?? 0,
        numChanges: s?.numChanges ?? 0,
        savedBytes,
      };
    } catch {
      return null;
    }
  }

  // ── Internal: stats ──

  private gatherIndexerStat(ix: IndexerEntry): IndexerStats {
    let docsIndexed = 0,
      totalHeadsTracked = 0,
      indexDocCount = 0;
    let totalSavedBytes = 0,
      totalOps = 0,
      totalChanges = 0;
    const perFolder: IndexDocStats[] = [];

    for (const fi of this.folders.values()) {
      const handle = fi.indexHandles.get(ix.id);
      const doc = handle?.doc();
      if (!doc) continue;

      indexDocCount++;
      const dk = doc.data ? Object.keys(doc.data).length : 0;
      const hk = doc.heads ? Object.keys(doc.heads).length : 0;
      docsIndexed += dk;
      totalHeadsTracked += hk;

      const s = this.getDocStats(handle!);
      perFolder.push({
        folderUrl: fi.url,
        docsIndexed: dk,
        headsTracked: hk,
        savedBytes: s?.savedBytes ?? 0,
        numOps: s?.numOps ?? 0,
        numChanges: s?.numChanges ?? 0,
      });
      totalSavedBytes += s?.savedBytes ?? 0;
      totalOps += s?.numOps ?? 0;
      totalChanges += s?.numChanges ?? 0;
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
  }
}
