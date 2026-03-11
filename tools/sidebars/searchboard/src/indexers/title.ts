import type { AutomergeUrl } from "@automerge/automerge-repo";
import { ImmutableString } from "@automerge/automerge";
import type {
  Indexer,
  DocMeta,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type TitleData = { title: ImmutableString };
type TitleEntry = { url: AutomergeUrl; title: string; titleLower: string };
type TitleState = TitleEntry[];

export const titleIndexer: Indexer<TitleData, TitleState> = {
  version: 2,

  async extract(_doc: unknown, meta: DocMeta): Promise<TitleData> {
    return { title: new ImmutableString(meta.name) };
  },

  build(entries: Iterable<[AutomergeUrl, TitleData]>): TitleState {
    const state: TitleState = [];
    for (const [url, data] of entries) {
      const title = data.title as unknown as string;
      state.push({ url, title, titleLower: title.toLowerCase() });
    }
    return state;
  },

  update(
    state: TitleState,
    docUrl: AutomergeUrl,
    entry: TitleData | null,
  ): TitleState {
    const filtered = state.filter((e) => e.url !== docUrl);
    if (entry) {
      const title = entry.title as unknown as string;
      filtered.push({ url: docUrl, title, titleLower: title.toLowerCase() });
    }
    return filtered;
  },

  describe(
    state: TitleState,
    docUrl: AutomergeUrl,
  ): Record<string, unknown> | undefined {
    if (!state) return undefined;
    const entry = state.find((e) => e.url === docUrl);
    if (entry) return { title: entry.title };
    return undefined;
  },

  async search(
    query: ParsedQuery,
    state: TitleState,
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (query.terms.length === 0 && query.phrases.length === 0) return [];

    const results: SearchResult[] = [];

    for (const entry of state) {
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
          docUrl: entry.url,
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
