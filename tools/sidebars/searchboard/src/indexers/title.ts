import type { AutomergeUrl } from "@automerge/automerge-repo";
import { ImmutableString } from "@automerge/automerge";
import type {
  Indexer,
  DocMeta,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type TitleEntry = { title: string; titleLower: string };
type TitleState = Map<AutomergeUrl, TitleEntry>;

export const titleIndexer: Indexer<ImmutableString, TitleState> = {
  version: 3,

  async extract(_doc: unknown, meta: DocMeta): Promise<ImmutableString> {
    return new ImmutableString(meta.name);
  },

  build(entries: Iterable<[AutomergeUrl, ImmutableString]>): TitleState {
    const state: TitleState = new Map();
    for (const [url, data] of entries) {
      const title = String(data);
      state.set(url, { title, titleLower: title.toLowerCase() });
    }
    return state;
  },

  update(
    state: TitleState,
    docUrl: AutomergeUrl,
    entry: ImmutableString | null,
  ): TitleState {
    if (entry) {
      const title = String(entry);
      state.set(docUrl, { title, titleLower: title.toLowerCase() });
    } else {
      state.delete(docUrl);
    }
    return state;
  },

  describe(
    state: TitleState,
    docUrl: AutomergeUrl,
  ): Record<string, unknown> | undefined {
    if (!state) return undefined;
    const entry = state.get(docUrl);
    if (entry) return { title: entry.title };
    return undefined;
  },

  async search(
    query: ParsedQuery,
    state: TitleState,
    allowedDocs?: Set<AutomergeUrl> | null,
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (query.terms.length === 0 && query.phrases.length === 0) return [];

    const results: SearchResult[] = [];

    for (const [url, entry] of state) {
      if (allowedDocs && !allowedDocs.has(url)) continue;

      let score = 0;

      for (const term of query.terms) {
        if (entry.titleLower.includes(term)) {
          score += 0.5;
          if (entry.titleLower.startsWith(term)) {
            score += 0.3;
          }
        }
      }

      for (const phrase of query.phrases) {
        if (entry.titleLower.includes(phrase.toLowerCase())) {
          score += 0.8;
        }
      }

      if (score > 0) {
        results.push({
          docUrl: url,
          score,
          matches: [{ field: "title", snippet: entry.title }],
        });
      }
    }

    return results;
  },

  shouldCompact(stats) {
    return stats.numOps > 50_000;
  },
};
