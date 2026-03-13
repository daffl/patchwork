import type { AutomergeUrl } from "@automerge/automerge-repo";
import { ImmutableString } from "@automerge/automerge";
import type {
  Indexer,
  DocMeta,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type DatatypeState = {
  typeToUrls: Map<string, Set<AutomergeUrl>>;
  docToType: Map<AutomergeUrl, string>;
};

export const datatypeIndexer: Indexer<ImmutableString, DatatypeState> = {
  version: 3,

  async extract(doc: unknown, meta: DocMeta): Promise<ImmutableString> {
    const patchwork = (doc as Record<string, unknown>)?.["@patchwork"] as
      | Record<string, unknown>
      | undefined;
    const type =
      typeof patchwork?.type === "string" ? patchwork.type : meta.type;
    return new ImmutableString(type);
  },

  build(entries: Iterable<[AutomergeUrl, ImmutableString]>): DatatypeState {
    const typeToUrls = new Map<string, Set<AutomergeUrl>>();
    const docToType = new Map<AutomergeUrl, string>();
    for (const [url, data] of entries) {
      const type = String(data);
      docToType.set(url, type);
      let set = typeToUrls.get(type);
      if (!set) { set = new Set(); typeToUrls.set(type, set); }
      set.add(url);
    }
    return { typeToUrls, docToType };
  },

  update(
    state: DatatypeState,
    docUrl: AutomergeUrl,
    entry: ImmutableString | null,
  ): DatatypeState {
    const oldType = state.docToType.get(docUrl);
    if (oldType !== undefined) {
      state.docToType.delete(docUrl);
      const set = state.typeToUrls.get(oldType);
      if (set) {
        set.delete(docUrl);
        if (set.size === 0) state.typeToUrls.delete(oldType);
      }
    }
    if (entry) {
      const type = String(entry);
      state.docToType.set(docUrl, type);
      let set = state.typeToUrls.get(type);
      if (!set) { set = new Set(); state.typeToUrls.set(type, set); }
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
    return state.typeToUrls.get(typeFilter) ?? new Set();
  },

  describe(
    state: DatatypeState,
    docUrl: AutomergeUrl,
  ): Record<string, unknown> | undefined {
    if (!state) return undefined;
    const type = state.docToType.get(docUrl);
    if (type !== undefined) return { type };
    return undefined;
  },

  async search(
    query: ParsedQuery,
    state: DatatypeState,
    allowedDocs?: Set<AutomergeUrl> | null,
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (Object.keys(query.filters).length === 0) return [];

    const typeFilter = query.filters["type"];
    if (!typeFilter) return [];

    const matching = state.typeToUrls.get(typeFilter);
    if (!matching) return [];

    const results: SearchResult[] = [];
    for (const docUrl of matching) {
      if (allowedDocs && !allowedDocs.has(docUrl)) continue;
      results.push({ docUrl, score: 1, matches: [{ field: "type", snippet: typeFilter }] });
    }
    return results;
  },

  shouldCompact(stats) {
    return stats.numOps > 50_000;
  },
};
