import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";
import type { PluginDescription } from "@inkandswitch/patchwork-plugins";

// ── Public types ──

export type DocMeta = { url: AutomergeUrl; name: string; type: string };

export type Indexer<T, S = unknown> = {
  version: number;

  extract(
    doc: unknown,
    meta: DocMeta,
    signal?: AbortSignal,
  ): Promise<T | null>;
  build(entries: Iterable<[AutomergeUrl, T]>): S;
  update(state: S, docUrl: AutomergeUrl, entry: T | null): S;
  search(
    query: ParsedQuery,
    state: S,
    allowedDocs?: Set<AutomergeUrl> | null,
  ): Promise<SearchResult[]>;

  /** Surgical Automerge write: mutate `stored` proxy to match `fresh`. Skips wholesale replacement. */
  write?(stored: any, fresh: T): void;
  filter?(query: ParsedQuery, state: S): Set<AutomergeUrl> | null;
  describe?(
    state: S,
    docUrl: AutomergeUrl,
  ): Record<string, unknown> | undefined;
  shouldCompact?(stats: CompactStats): boolean;
};

export type ParsedQuery = {
  terms: string[];
  phrases: string[];
  filters: Record<string, string>;
};

export type SearchResult = {
  docUrl: AutomergeUrl;
  score: number;
  matches: SearchMatch[];
};

export type SearchMatch = {
  field: string;
  snippet?: string;
};

export type CompactStats = {
  numOps: number;
  numChanges: number;
  savedBytes: number;
};

export type FailedIndex = {
  indexerId: string;
  url: AutomergeUrl;
  error: string;
};

export type FolderStatus = {
  indexed: boolean;
  indexerIds: string[];
  failedIndexes: FailedIndex[];
  state: "normal" | "error";
};

export type EngineStats = {
  folders: number;
  indexedFolders: number;
  unindexedFolders: number;
  failedIndexCount: number;
  indexers: number;
  trackedDocs: number;
  perIndexer: IndexerStats[];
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

export type IndexDocStats = {
  folderUrl: AutomergeUrl;
  docsIndexed: number;
  headsTracked: number;
  savedBytes: number;
  numOps: number;
  numChanges: number;
};

export type InitProgress = {
  phase: "folders" | "indexes";
  loaded: number;
  total: number;
};

// ── Plugin registration ──

export interface IndexDescription extends PluginDescription {
  type: "patchwork:index";
}

// ── Internal types (used by engine.ts) ──

export type IndexedFolderDoc = FolderDoc & {
  "@patchwork": {
    indexes?: {
      "@engine-version"?: number;
      [indexerId: string]: AutomergeUrl | number | undefined;
    };
    [key: string]: unknown;
  };
};

export type IndexDoc = {
  "@patchwork": { type: "patchwork:index-data" };
  indexerId: string;
  indexerVersion: number;
  heads: Record<AutomergeUrl, HeadsEntry>;
  data: Record<AutomergeUrl, unknown>;
};

export type HeadsEntry = {
  current: Record<string, true>;
  past: Record<string, true>;
};
