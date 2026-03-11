import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { DocLink } from "@inkandswitch/patchwork-filesystem";
import type {
  IndexImplementation,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";

type DatatypeData = { type: string };
type DatatypeState = Map<string, Set<AutomergeUrl>>;

export const datatypeIndexer: IndexImplementation<DatatypeData, DatatypeState> =
  {
    version: 1,

    async index(doc: unknown, link: DocLink): Promise<DatatypeData> {
      const patchwork = (doc as Record<string, unknown>)?.["@patchwork"] as
        | Record<string, unknown>
        | undefined;
      const type =
        typeof patchwork?.type === "string" ? patchwork.type : link.type;
      return { type };
    },

    writeData(data: any, docUrl: AutomergeUrl, entry: DatatypeData): void {
      for (const [_type, urls] of Object.entries(data)) {
        if (urls && typeof urls === "object" && (urls as any)[docUrl]) {
          delete (urls as any)[docUrl];
        }
      }
      if (!data[entry.type]) data[entry.type] = {};
      data[entry.type][docUrl] = true;
    },

    removeData(data: any, docUrl: AutomergeUrl): void {
      for (const [_type, urls] of Object.entries(data)) {
        if (urls && typeof urls === "object" && (urls as any)[docUrl]) {
          delete (urls as any)[docUrl];
        }
      }
    },

    build(dataSections: any[]): DatatypeState {
      const state: DatatypeState = new Map();
      for (const section of dataSections) {
        if (!section) continue;
        for (const [type, urls] of Object.entries(section)) {
          if (!urls || typeof urls !== "object") continue;
          let set = state.get(type);
          if (!set) {
            set = new Set();
            state.set(type, set);
          }
          for (const url of Object.keys(urls as Record<string, unknown>)) {
            set.add(url as AutomergeUrl);
          }
        }
      }
      return state;
    },

    update(
      state: DatatypeState,
      docUrl: AutomergeUrl,
      entry: DatatypeData | null
    ): DatatypeState {
      for (const set of state.values()) {
        set.delete(docUrl);
      }
      if (entry) {
        let set = state.get(entry.type);
        if (!set) {
          set = new Set();
          state.set(entry.type, set);
        }
        set.add(docUrl);
      }
      return state;
    },

    filter(
      query: ParsedQuery,
      state: DatatypeState
    ): Set<AutomergeUrl> | null {
      if (!state) return null;
      const typeFilter = query.filters["type"];
      if (!typeFilter) return null;
      return state.get(typeFilter) ?? new Set();
    },

    describe(
      state: DatatypeState,
      docUrl: AutomergeUrl
    ): Record<string, unknown> | undefined {
      if (!state) return undefined;
      for (const [type, urls] of state) {
        if (urls.has(docUrl)) return { type };
      }
      return undefined;
    },

    async search(
      query: ParsedQuery,
      state: DatatypeState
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
