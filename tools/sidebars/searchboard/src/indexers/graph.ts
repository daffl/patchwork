import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { Indexer, DocMeta } from "../search/types.ts";

type GraphData = AutomergeUrl[];

export type GraphState = {
  outgoing: Map<AutomergeUrl, Set<AutomergeUrl>>;
  incoming: Map<AutomergeUrl, Set<AutomergeUrl>>;
};

const AUTOMERGE_URL_RE = /automerge:[1-9A-HJ-NP-Za-km-z]{20,100}/g;

function extractLinks(doc: unknown, selfUrl: AutomergeUrl): AutomergeUrl[] {
  const links = new Set<AutomergeUrl>();

  function walk(val: unknown) {
    if (typeof val === "string") {
      for (const match of val.matchAll(AUTOMERGE_URL_RE)) {
        const url = match[0] as AutomergeUrl;
        if (url !== selfUrl) links.add(url);
      }
    } else if (Array.isArray(val)) {
      for (const item of val) walk(item);
    } else if (val && typeof val === "object") {
      for (const v of Object.values(val as Record<string, unknown>)) walk(v);
    }
  }

  walk(doc);
  return [...links];
}

export const graphIndexer: Indexer<GraphData, GraphState> = {
  version: 1,

  async extract(doc: unknown, meta: DocMeta): Promise<GraphData> {
    return extractLinks(doc, meta.url);
  },

  init(): GraphState {
    return { outgoing: new Map(), incoming: new Map() };
  },

  apply(
    state: GraphState,
    docUrl: AutomergeUrl,
    data: GraphData | null,
  ): GraphState {
    const oldLinks = state.outgoing.get(docUrl);
    if (oldLinks) {
      for (const target of oldLinks) {
        state.incoming.get(target)?.delete(docUrl);
      }
    }

    if (data && data.length > 0) {
      const linkSet = new Set(data);
      state.outgoing.set(docUrl, linkSet);
      for (const target of linkSet) {
        let inc = state.incoming.get(target);
        if (!inc) {
          inc = new Set();
          state.incoming.set(target, inc);
        }
        inc.add(docUrl);
      }
    } else {
      state.outgoing.delete(docUrl);
    }

    return state;
  },
};
