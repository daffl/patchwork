import type { AutomergeUrl, DocHandle, Repo } from "@automerge/automerge-repo";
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
  IndexEntry,
  IndexImplementation,
  ParsedQuery,
  SearchResult,
  SearchMatch,
} from "./types.ts";

const log = (...args: unknown[]) =>
  console.log("[searchboard:engine]", ...args);
const warn = (...args: unknown[]) =>
  console.warn("[searchboard:engine]", ...args);

type IndexerEntry = {
  id: string;
  impl: IndexImplementation<any, any>;
  state: any;
  allEntries: Map<AutomergeUrl, any>;
};

type FolderInfo = {
  url: AutomergeUrl;
  handle: DocHandle<IndexedFolderDoc>;
  indexHandles: Map<string, DocHandle<IndexDoc>>;
  indexed: boolean;
};

export type SearchEngine = {
  init(folderUrl: AutomergeUrl, repo: Repo): Promise<void>;
  search(query: ParsedQuery): Promise<SearchResult[]>;
  indexFolder(
    folderUrl: AutomergeUrl,
    options?: { recursive?: boolean }
  ): Promise<void>;
  indexDoc(docUrl: AutomergeUrl): Promise<void>;
  destroy(): void;
  isIndexed(folderUrl: AutomergeUrl): boolean;
};

export function createSearchEngine(): SearchEngine {
  let repo: Repo;
  let indexers: IndexerEntry[] = [];
  const folders = new Map<AutomergeUrl, FolderInfo>();
  const reverseLookup = new Map<AutomergeUrl, Set<AutomergeUrl>>();
  const cleanups: (() => void)[] = [];
  let destroyed = false;

  function headsToSet(heads: string[]): Set<string> {
    return new Set(heads);
  }

  function headsEqual(a: Set<string>, b: Record<string, true>): boolean {
    const bKeys = Object.keys(b);
    if (a.size !== bKeys.length) return false;
    for (const key of bKeys) {
      if (!a.has(key)) return false;
    }
    return true;
  }

  /**
   * Two-phase staleness/regression check.
   * Returns true if we should proceed with indexing.
   */
  function shouldIndex(
    handle: DocHandle<unknown>,
    existingEntry: IndexEntry | undefined
  ): { proceed: boolean; needsDocLoad: boolean } {
    if (!existingEntry) return { proceed: true, needsDocLoad: true };

    const currentHeads = headsToSet(handle.heads());
    if (headsEqual(currentHeads, existingEntry.heads)) {
      return { proceed: false, needsDocLoad: false };
    }

    return { proceed: true, needsDocLoad: true };
  }

  /**
   * Phase 2: After loading the doc, verify we aren't regressing the index.
   */
  function shouldOverwrite(
    doc: Automerge.Doc<unknown>,
    existingEntry: IndexEntry | undefined
  ): boolean {
    if (!existingEntry) return true;

    const storedHeads = Object.keys(
      existingEntry.heads
    ) as unknown as Automerge.Heads;
    const missing = Automerge.getMissingDeps(doc, storedHeads);
    return missing.length === 0;
  }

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

  async function walkFolderTree(
    rootUrl: AutomergeUrl,
    visited: Set<AutomergeUrl>
  ): Promise<void> {
    if (visited.has(rootUrl)) return;
    visited.add(rootUrl);

    let handle: DocHandle<IndexedFolderDoc>;
    try {
      handle = await repo.find<IndexedFolderDoc>(rootUrl);
    } catch (e) {
      warn("Failed to load folder", rootUrl, e);
      return;
    }

    const doc = handle.doc();
    if (!doc || !doc.docs) return;

    const folderInfo: FolderInfo = {
      url: rootUrl,
      handle,
      indexHandles: new Map(),
      indexed:
        !!doc["@patchwork"]?.indexes &&
        Object.keys(doc["@patchwork"].indexes).length > 0,
    };
    folders.set(rootUrl, folderInfo);

    // clean up misplaced top-level indexes from older versions
    if ((doc as any).indexes) {
      log("Cleaning up misplaced top-level indexes on", rootUrl);
      handle.change((f: any) => {
        delete f.indexes;
      });
    }

    buildReverseLookup(rootUrl, doc.docs);

    const indexes = doc["@patchwork"]?.indexes;
    if (indexes) {
      for (const [indexerId, indexDocUrl] of Object.entries(indexes)) {
        try {
          const indexHandle = await repo.find<IndexDoc>(indexDocUrl);
          folderInfo.indexHandles.set(indexerId, indexHandle);

          const indexDoc = indexHandle.doc();
          if (indexDoc?.entries) {
            const indexer = indexers.find((ix) => ix.id === indexerId);
            if (indexer) {
              for (const [docUrl, entry] of Object.entries(indexDoc.entries)) {
                indexer.allEntries.set(docUrl as AutomergeUrl, entry.data);
              }
            }
          }

          const unsub = indexHandle.on("change", () => {
            if (destroyed) return;
            rebuildFromAllEntries();
          });
          cleanups.push(() => indexHandle.off("change", unsub as any));
        } catch (e) {
          warn("Failed to load index doc", indexDocUrl, e);
        }
      }
    }

    // recurse into subfolders
    for (const link of doc.docs) {
      if (link.type === "folder") {
        await walkFolderTree(link.url, visited);
      }
    }
  }

  function rebuildFromAllEntries(): void {
    for (const indexer of indexers) {
      // re-collect entries from all index docs
      indexer.allEntries.clear();
      for (const folder of folders.values()) {
        const indexHandle = folder.indexHandles.get(indexer.id);
        if (!indexHandle) continue;
        const indexDoc = indexHandle.doc();
        if (!indexDoc?.entries) continue;
        for (const [docUrl, entry] of Object.entries(indexDoc.entries)) {
          indexer.allEntries.set(docUrl as AutomergeUrl, entry.data);
        }
      }
      indexer.state = indexer.impl.build(indexer.allEntries);
    }
  }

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
        allEntries: new Map(),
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
          allEntries: new Map(),
        });
        rebuildFromAllEntries();
      } catch (e) {
        warn("Failed to load late-arriving indexer", plugin.id, e);
      }
    });
    cleanups.push(unsub);
  }

  const engine: SearchEngine = {
    async init(folderUrl: AutomergeUrl, r: Repo): Promise<void> {
      repo = r;
      await loadIndexerPlugins();
      await walkFolderTree(folderUrl, new Set());

      for (const indexer of indexers) {
        indexer.state = indexer.impl.build(indexer.allEntries);
      }

      log(
        `Initialized: ${folders.size} folders, ${indexers.length} indexers, ${reverseLookup.size} docs`
      );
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

      // find type-filtered docUrls if filters exist
      let allowedDocs: Set<AutomergeUrl> | null = null;
      if (query.filters["type"]) {
        const dtIndexer = indexers.find((ix) => ix.id === "datatype");
        if (dtIndexer) {
          const dtResults = await dtIndexer.impl.search(query, dtIndexer.state);
          allowedDocs = new Set(dtResults.map((r) => r.docUrl));
        }
      }

      // merge results by docUrl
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
      options?: { recursive?: boolean }
    ): Promise<void> {
      let folderInfo = folders.get(folderUrl);
      if (!folderInfo) {
        try {
          const handle = await repo.find<IndexedFolderDoc>(folderUrl);
          folderInfo = {
            url: folderUrl,
            handle,
            indexHandles: new Map(),
            indexed: false,
          };
          folders.set(folderUrl, folderInfo);
          const doc = handle.doc();
          if (doc?.docs) buildReverseLookup(folderUrl, doc.docs);
        } catch (e) {
          warn("Failed to load folder for indexing", folderUrl, e);
          return;
        }
      }

      const doc = folderInfo.handle.doc();
      if (!doc || !doc.docs) return;

      // ensure index docs exist for each indexer
      for (const indexer of indexers) {
        if (!folderInfo.indexHandles.has(indexer.id)) {
          const indexDocHandle = repo.create<IndexDoc>();
          indexDocHandle.change((d: any) => {
            d["@patchwork"] = { type: "patchwork:index-data" };
            d.indexerId = indexer.id;
            d.entries = {};
          });

          folderInfo.handle.change((f: any) => {
            if (!f["@patchwork"]) f["@patchwork"] = {};
            if (!f["@patchwork"].indexes) f["@patchwork"].indexes = {};
            f["@patchwork"].indexes[indexer.id] = indexDocHandle.url;
          });

          folderInfo.indexHandles.set(indexer.id, indexDocHandle);

          const unsub = indexDocHandle.on("change", () => {
            if (destroyed) return;
            rebuildFromAllEntries();
          });
          cleanups.push(() => indexDocHandle.off("change", unsub as any));
        }
      }

      folderInfo.indexed = true;

      // index each leaf doc in the folder
      for (const link of doc.docs) {
        if (link.type === "folder") continue;

        try {
          const docHandle = await repo.find(link.url);

          for (const indexer of indexers) {
            const indexHandle = folderInfo.indexHandles.get(indexer.id)!;
            const indexDoc = indexHandle.doc();
            const existingEntry = indexDoc?.entries?.[link.url] as
              | IndexEntry
              | undefined;

            const check = shouldIndex(docHandle, existingEntry);
            if (!check.proceed) continue;

            const rawDoc = docHandle.doc();
            if (
              !shouldOverwrite(rawDoc as Automerge.Doc<unknown>, existingEntry)
            )
              continue;

            try {
              const data = await indexer.impl.index(rawDoc, link);
              const heads: Record<string, true> = {};
              for (const h of docHandle.heads()) heads[h] = true;

              indexHandle.change((d: any) => {
                if (!d.entries) d.entries = {};
                d.entries[link.url] = { heads, data };
              });

              indexer.allEntries.set(link.url, data);
            } catch (e) {
              warn(`Indexer ${indexer.id} failed on ${link.name}`, e);
            }
          }
        } catch (e) {
          warn(`Failed to load doc ${link.name} (${link.url})`, e);
        }
      }

      // sweep orphaned entries
      const docUrlsInFolder = new Set(
        doc.docs.filter((l) => l.type !== "folder").map((l) => l.url)
      );
      for (const indexer of indexers) {
        const indexHandle = folderInfo.indexHandles.get(indexer.id);
        if (!indexHandle) continue;
        const indexDoc = indexHandle.doc();
        if (!indexDoc?.entries) continue;

        const orphaned = Object.keys(indexDoc.entries).filter(
          (url) => !docUrlsInFolder.has(url as AutomergeUrl)
        );
        if (orphaned.length > 0) {
          indexHandle.change((d: any) => {
            for (const url of orphaned) {
              delete d.entries[url];
            }
          });
        }
      }

      // rebuild in-memory state
      rebuildFromAllEntries();

      // recurse if requested
      if (options?.recursive) {
        for (const link of doc.docs) {
          if (link.type === "folder") {
            await engine.indexFolder(link.url, { recursive: true });
          }
        }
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
          const docHandle = await repo.find(link.url);

          for (const indexer of indexers) {
            const indexHandle = folderInfo.indexHandles.get(indexer.id);
            if (!indexHandle) continue;

            const indexDoc = indexHandle.doc();
            const existingEntry = indexDoc?.entries?.[docUrl] as
              | IndexEntry
              | undefined;

            const check = shouldIndex(docHandle, existingEntry);
            if (!check.proceed) continue;

            const rawDoc = docHandle.doc();
            if (
              !shouldOverwrite(rawDoc as Automerge.Doc<unknown>, existingEntry)
            )
              continue;

            try {
              const data = await indexer.impl.index(rawDoc, link);
              const heads: Record<string, true> = {};
              for (const h of docHandle.heads()) heads[h] = true;

              indexHandle.change((d: any) => {
                if (!d.entries) d.entries = {};
                d.entries[docUrl] = { heads, data };
              });

              indexer.allEntries.set(docUrl, data);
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

    isIndexed(folderUrl: AutomergeUrl): boolean {
      return folders.get(folderUrl)?.indexed ?? false;
    },

    destroy(): void {
      destroyed = true;
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
      folders.clear();
      reverseLookup.clear();
      indexers = [];
    },
  };

  return engine;
}
