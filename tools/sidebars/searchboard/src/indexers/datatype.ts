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
    async index(doc: unknown, link: DocLink): Promise<DatatypeData> {
      const patchwork = (doc as Record<string, unknown>)?.["@patchwork"] as
        | Record<string, unknown>
        | undefined;
      const type =
        typeof patchwork?.type === "string" ? patchwork.type : link.type;
      return { type };
    },

    build(entries: Map<AutomergeUrl, DatatypeData>): DatatypeState {
      const state: DatatypeState = new Map();
      for (const [url, data] of entries) {
        let set = state.get(data.type);
        if (!set) {
          set = new Set();
          state.set(data.type, set);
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
      // remove from all type sets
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

    async search(
      query: ParsedQuery,
      state: DatatypeState,
    ): Promise<SearchResult[]> {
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
  };
