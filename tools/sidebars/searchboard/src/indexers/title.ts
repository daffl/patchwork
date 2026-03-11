import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { DocLink } from "@inkandswitch/patchwork-filesystem";
import type {
  IndexImplementation,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type TitleData = { title: string };
type TitleEntry = { url: AutomergeUrl; title: string; titleLower: string };
type TitleState = TitleEntry[];

export const titleIndexer: IndexImplementation<TitleData, TitleState> = {
  version: 1,

  async index(_doc: unknown, link: DocLink): Promise<TitleData> {
    return { title: link.name };
  },

  writeData(data: any, docUrl: AutomergeUrl, entry: TitleData): void {
    data[docUrl] = entry;
  },

  removeData(data: any, docUrl: AutomergeUrl): void {
    delete data[docUrl];
  },

  build(dataSections: any[]): TitleState {
    const all = new Map<AutomergeUrl, TitleData>();
    for (const section of dataSections) {
      if (!section) continue;
      for (const [url, entry] of Object.entries(section)) {
        all.set(url as AutomergeUrl, entry as TitleData);
      }
    }
    const state: TitleState = [];
    for (const [url, data] of all) {
      state.push({
        url,
        title: data.title,
        titleLower: data.title.toLowerCase(),
      });
    }
    return state;
  },

  update(
    state: TitleState,
    docUrl: AutomergeUrl,
    entry: TitleData | null
  ): TitleState {
    const filtered = state.filter((e) => e.url !== docUrl);
    if (entry) {
      filtered.push({
        url: docUrl,
        title: entry.title,
        titleLower: entry.title.toLowerCase(),
      });
    }
    return filtered;
  },

  describe(
    state: TitleState,
    docUrl: AutomergeUrl
  ): Record<string, unknown> | undefined {
    if (!state) return undefined;
    const entry = state.find((e) => e.url === docUrl);
    if (entry) return { title: entry.title };
    return undefined;
  },

  async search(
    query: ParsedQuery,
    state: TitleState
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (query.terms.length === 0 && query.phrases.length === 0) return [];

    const results: SearchResult[] = [];

    for (const entry of state) {
      let score = 0;
      const snippets: string[] = [];

      for (const term of query.terms) {
        if (entry.titleLower.includes(term)) {
          score += 0.5;
          snippets.push(term);
          if (entry.titleLower.startsWith(term)) {
            score += 0.3;
          }
        }
      }

      for (const phrase of query.phrases) {
        if (entry.titleLower.includes(phrase.toLowerCase())) {
          score += 0.8;
          snippets.push(phrase);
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
