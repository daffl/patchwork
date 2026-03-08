import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { DocLink, FolderDoc } from "@inkandswitch/patchwork-filesystem";
import type { PluginDescription } from "@inkandswitch/patchwork-plugins";

export type IndexedFolderDoc = FolderDoc & {
  "@patchwork": {
    indexes?: Record<string, AutomergeUrl>;
    [key: string]: unknown;
  };
};

export interface IndexDescription extends PluginDescription {
  type: "patchwork:index";
}

export type IndexImplementation<T, S = any> = {
  index(doc: unknown, link: DocLink): Promise<T>;
  build(entries: Map<AutomergeUrl, T>): S;
  update(state: S, docUrl: AutomergeUrl, entry: T | null): S;
  search(query: ParsedQuery, state: S): Promise<SearchResult[]>;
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

export type IndexDoc<T = unknown> = {
  "@patchwork": { type: "patchwork:index-data" };
  indexerId: string;
  entries: Record<string, IndexEntry<T>>;
};

export type IndexEntry<T = unknown> = {
  heads: Record<string, true>;
  data: T;
};
