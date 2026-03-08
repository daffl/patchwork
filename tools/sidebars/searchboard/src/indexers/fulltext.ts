import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { DocLink } from "@inkandswitch/patchwork-filesystem";
import type {
  IndexImplementation,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";
import { extractText } from "../search/text-extraction.ts";

type FulltextData = {
  terms: Record<string, number[]>;
  totalTerms: number;
};

type Posting = { url: AutomergeUrl; positions: number[] };

type FulltextState = {
  index: Map<string, Posting[]>;
  docLengths: Map<AutomergeUrl, number>;
  avgDocLength: number;
  totalDocs: number;
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function buildTermPositions(tokens: string[]): Record<string, number[]> {
  const positions: Record<string, number[]> = Object.create(null);
  for (let i = 0; i < tokens.length; i++) {
    const term = tokens[i];
    if (!positions[term]) positions[term] = [];
    positions[term].push(i);
  }
  return positions;
}

function bm25Score(
  tf: number,
  df: number,
  docLen: number,
  avgDocLen: number,
  totalDocs: number,
  k1 = 1.5,
  b = 0.75
): number {
  const idf = Math.log((totalDocs - df + 0.5) / (df + 0.5) + 1);
  const tfNorm =
    (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / avgDocLen)));
  return idf * tfNorm;
}

function hasConsecutivePositions(positionArrays: number[][]): boolean {
  if (positionArrays.length === 0) return false;
  if (positionArrays.length === 1) return positionArrays[0].length > 0;

  const first = positionArrays[0];
  for (const startPos of first) {
    let found = true;
    for (let offset = 1; offset < positionArrays.length; offset++) {
      if (!positionArrays[offset].includes(startPos + offset)) {
        found = false;
        break;
      }
    }
    if (found) return true;
  }
  return false;
}

export const fulltextIndexer: IndexImplementation<FulltextData, FulltextState> =
  {
    async index(doc: unknown, link: DocLink): Promise<FulltextData> {
      const text = extractText(doc, link.type);
      const tokens = tokenize(text);
      return {
        terms: buildTermPositions(tokens),
        totalTerms: tokens.length,
      };
    },

    build(entries: Map<AutomergeUrl, FulltextData>): FulltextState {
      const index = new Map<string, Posting[]>();
      const docLengths = new Map<AutomergeUrl, number>();
      let totalLen = 0;

      for (const [url, data] of entries) {
        docLengths.set(url, data.totalTerms);
        totalLen += data.totalTerms;

        for (const [term, positions] of Object.entries(data.terms)) {
          let postings = index.get(term);
          if (!postings) {
            postings = [];
            index.set(term, postings);
          }
          postings.push({ url, positions });
        }
      }

      const totalDocs = entries.size;
      return {
        index,
        docLengths,
        avgDocLength: totalDocs > 0 ? totalLen / totalDocs : 0,
        totalDocs,
      };
    },

    update(
      state: FulltextState,
      docUrl: AutomergeUrl,
      entry: FulltextData | null
    ): FulltextState {
      // remove old postings for this doc
      for (const [term, postings] of state.index) {
        const filtered = postings.filter((p) => p.url !== docUrl);
        if (filtered.length === 0) {
          state.index.delete(term);
        } else {
          state.index.set(term, filtered);
        }
      }

      const oldLen = state.docLengths.get(docUrl) ?? 0;
      state.docLengths.delete(docUrl);

      if (entry) {
        state.docLengths.set(docUrl, entry.totalTerms);

        for (const [term, positions] of Object.entries(entry.terms)) {
          let postings = state.index.get(term);
          if (!postings) {
            postings = [];
            state.index.set(term, postings);
          }
          postings.push({ url: docUrl, positions });
        }

        state.totalDocs = state.docLengths.size;
        const totalLen = Array.from(state.docLengths.values()).reduce(
          (a, b) => a + b,
          0
        );
        state.avgDocLength =
          state.totalDocs > 0 ? totalLen / state.totalDocs : 0;
      } else {
        state.totalDocs = state.docLengths.size;
        const totalLen = Array.from(state.docLengths.values()).reduce(
          (a, b) => a + b,
          0
        );
        state.avgDocLength =
          state.totalDocs > 0 ? totalLen / state.totalDocs : 0;
      }

      return state;
    },

    async search(
      query: ParsedQuery,
      state: FulltextState
    ): Promise<SearchResult[]> {
      if (query.terms.length === 0 && query.phrases.length === 0) return [];

      const docScores = new Map<AutomergeUrl, number>();
      const docMatchedTerms = new Map<AutomergeUrl, Set<string>>();

      // BM25 scoring for terms
      for (const term of query.terms) {
        const termLower = term.toLowerCase();
        const postings = state.index.get(termLower);
        if (!postings) continue;

        const df = postings.length;
        for (const posting of postings) {
          const tf = posting.positions.length;
          const docLen = state.docLengths.get(posting.url) ?? 0;
          const score = bm25Score(
            tf,
            df,
            docLen,
            state.avgDocLength,
            state.totalDocs
          );
          docScores.set(posting.url, (docScores.get(posting.url) ?? 0) + score);
          let matched = docMatchedTerms.get(posting.url);
          if (!matched) {
            matched = new Set();
            docMatchedTerms.set(posting.url, matched);
          }
          matched.add(term);
        }
      }

      // phrase matching: filter to only docs that have consecutive positions
      for (const phrase of query.phrases) {
        const phraseTerms = tokenize(phrase);
        if (phraseTerms.length === 0) continue;

        const termPostings = phraseTerms.map((t) => state.index.get(t));
        if (termPostings.some((p) => !p)) continue;

        const candidateDocs = new Set<AutomergeUrl>();
        for (const posting of termPostings[0]!) {
          candidateDocs.add(posting.url);
        }

        for (const docUrl of candidateDocs) {
          const positionArrays = phraseTerms.map((t) => {
            const postings = state.index.get(t);
            const docPosting = postings?.find((p) => p.url === docUrl);
            return docPosting?.positions ?? [];
          });

          if (hasConsecutivePositions(positionArrays)) {
            docScores.set(docUrl, (docScores.get(docUrl) ?? 0) + 2.0);
            let matched = docMatchedTerms.get(docUrl);
            if (!matched) {
              matched = new Set();
              docMatchedTerms.set(docUrl, matched);
            }
            matched.add(`"${phrase}"`);
          }
        }
      }

      const maxScore = Math.max(...docScores.values(), 0.001);

      return Array.from(docScores.entries()).map(([docUrl, score]) => {
        const matched = docMatchedTerms.get(docUrl);
        const snippet = matched ? [...matched].join(", ") : undefined;
        return {
          docUrl,
          score: score / maxScore,
          matches: [{ field: "fulltext", snippet }],
        };
      });
    },
  };
