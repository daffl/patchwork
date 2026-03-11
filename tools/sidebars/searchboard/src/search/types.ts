import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { DocLink, FolderDoc } from "@inkandswitch/patchwork-filesystem";
import type { PluginDescription } from "@inkandswitch/patchwork-plugins";

export type IndexedFolderDoc = FolderDoc & {
  "@patchwork": {
    indexes?: {
      "@engine-version"?: number;
      [indexerId: string]: AutomergeUrl | number | undefined;
    };
    [key: string]: unknown;
  };
};

export interface IndexDescription extends PluginDescription {
  type: "patchwork:index";
}

export type IndexDocCompactStats = {
  numOps: number;
  numChanges: number;
  savedBytes: number;
};

export type IndexImplementation<T, S = any> = {
  version: number;

  index(doc: unknown, link: DocLink, signal?: AbortSignal): Promise<T>;

  writeData(data: any, docUrl: AutomergeUrl, entry: T): void;
  removeData(data: any, docUrl: AutomergeUrl): void;

  build(dataSections: any[]): S;
  update(state: S, docUrl: AutomergeUrl, entry: T | null): S;
  search(query: ParsedQuery, state: S): Promise<SearchResult[]>;

  describe?(state: S, docUrl: AutomergeUrl): Record<string, unknown> | undefined;
  filter?(query: ParsedQuery, state: S): Set<AutomergeUrl> | null;
  shouldCompact?(stats: IndexDocCompactStats): boolean;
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

export type IndexDoc = {
  "@patchwork": { type: "patchwork:index-data" };
  indexerId: string; // "nomic-embed-1.5", "fulltext", "title", "datatype"
  indexerVersion: number;
  heads: Record<AutomergeUrl, HeadsEntry>;
  data: unknown; // { 'markdown': {doc1: true,doc2: true,doc3: true} } or { 'url1': [...vector] } or { 'url1': 'Some Title' }
};

export type HeadsEntry = {
  current: Record<string, true>;
  past: Record<string, true>;
};
