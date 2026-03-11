import type { AutomergeUrl } from "@automerge/automerge-repo";
import { ImmutableString } from "@automerge/automerge";
import type {
  Indexer,
  DocMeta,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type DatatypeData = { type: ImmutableString };
type DatatypeState = Map<string, Set<AutomergeUrl>>;

export const datatypeIndexer: Indexer<DatatypeData, DatatypeState> = {
  version: 2,

  async extract(doc: unknown, meta: DocMeta): Promise<DatatypeData> {
    const patchwork = (doc as Record<string, unknown>)?.["@patchwork"] as
      | Record<string, unknown>
      | undefined;
    const type =
      typeof patchwork?.type === "string" ? patchwork.type : meta.type;
    return { type: new ImmutableString(type) };
  },

  build(entries: Iterable<[AutomergeUrl, DatatypeData]>): DatatypeState {
    const state: DatatypeState = new Map();
    for (const [url, data] of entries) {
      const type = data.type as unknown as string;
      let set = state.get(type);
      if (!set) {
        set = new Set();
        state.set(type, set);
      }
      set.add(url);
    }
    return state;
  },

  update(
    state: DatatypeState,
    docUrl: AutomergeUrl,
    entry: DatatypeData | null,
  ): DatatypeState {
    for (const set of state.values()) {
      set.delete(docUrl);
    }
    if (entry) {
      const type = entry.type as unknown as string;
      let set = state.get(type);
      if (!set) {
        set = new Set();
        state.set(type, set);
      }
      set.add(docUrl);
    }
    return state;
  },

  filter(
    query: ParsedQuery,
    state: DatatypeState,
  ): Set<AutomergeUrl> | null {
    if (!state) return null;
    const typeFilter = query.filters["type"];
    if (!typeFilter) return null;
    return state.get(typeFilter) ?? new Set();
  },

  describe(
    state: DatatypeState,
    docUrl: AutomergeUrl,
  ): Record<string, unknown> | undefined {
    if (!state) return undefined;
    for (const [type, urls] of state) {
      if (urls.has(docUrl)) return { type };
    }
    return undefined;
  },

  async search(
    query: ParsedQuery,
    state: DatatypeState,
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (Object.keys(query.filters).length === 0) return [];

    const typeFilter = query.filters["type"];
    if (!typeFilter) return [];

    const matching = state.get(typeFilter);
    if (!matching) return [];

    return Array.from(matching).map((docUrl) => ({
      docUrl,
      score: 1,
      matches: [{ field: "type", snippet: typeFilter }],
    }));
  },

  shouldCompact(stats) {
    return stats.numOps > 50_000;
  },
};
