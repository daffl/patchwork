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

function encodeVarints(nums: number[]): Uint8Array {
  const buf: number[] = [];
  for (const n of nums) {
    let v = n;
    while (v >= 0x80) {
      buf.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    buf.push(v & 0x7f);
  }
  return new Uint8Array(buf);
}

function decodeVarints(buf: Uint8Array): number[] {
  const nums: number[] = [];
  let i = 0;
  while (i < buf.length) {
    let n = 0,
      shift = 0;
    while (i < buf.length) {
      const b = buf[i++];
      n |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
    }
    nums.push(n >>> 0);
  }
  return nums;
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
    version: 2,

    async index(doc: unknown, link: DocLink): Promise<FulltextData> {
      const text = extractText(doc, link.type);
      const tokens = tokenize(text);
      return {
        terms: buildTermPositions(tokens),
        totalTerms: tokens.length,
      };
    },

    writeData(data: any, docUrl: AutomergeUrl, entry: FulltextData): void {
      if (!data.terms) data.terms = {};
      if (!data.docTerms) data.docTerms = {};
      if (!data.docLengths) data.docLengths = {};

      const oldTerms = data.docTerms[docUrl];
      if (oldTerms) {
        for (const term of Object.keys(oldTerms)) {
          if (data.terms[term]) delete data.terms[term][docUrl];
        }
      }

      const newTermSet: Record<string, true> = Object.create(null);
      for (const [term, positions] of Object.entries(entry.terms)) {
        if (!data.terms[term]) data.terms[term] = {};
        data.terms[term][docUrl] = encodeVarints(positions);
        newTermSet[term] = true;
      }
      data.docTerms[docUrl] = newTermSet;
      data.docLengths[docUrl] = entry.totalTerms;
    },

    removeData(data: any, docUrl: AutomergeUrl): void {
      if (!data.terms || !data.docTerms) return;
      const oldTerms = data.docTerms[docUrl];
      if (oldTerms) {
        for (const term of Object.keys(oldTerms)) {
          if (data.terms[term]) {
            delete data.terms[term][docUrl];
          }
        }
      }
      delete data.docTerms[docUrl];
      if (data.docLengths) delete data.docLengths[docUrl];
    },

    build(dataSections: any[]): FulltextState {
      const index = new Map<string, Posting[]>();
      const docLengths = new Map<AutomergeUrl, number>();

      for (const section of dataSections) {
        if (!section?.terms) continue;
        for (const [term, docs] of Object.entries(section.terms)) {
          if (!docs || typeof docs !== "object") continue;
          let postings = index.get(term);
          if (!postings) {
            postings = [];
            index.set(term, postings);
          }
          for (const [url, positions] of Object.entries(
            docs as Record<string, unknown>
          )) {
            if (positions instanceof Uint8Array) {
              postings.push({
                url: url as AutomergeUrl,
                positions: decodeVarints(positions),
              });
            }
          }
        }
        if (section.docLengths) {
          for (const [url, len] of Object.entries(section.docLengths)) {
            if (typeof len === "number") {
              docLengths.set(url as AutomergeUrl, len);
            }
          }
        }
      }

      const totalDocs = docLengths.size;
      const totalLen = [...docLengths.values()].reduce((a, b) => a + b, 0);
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
      for (const [term, postings] of state.index) {
        const filtered = postings.filter((p) => p.url !== docUrl);
        if (filtered.length === 0) {
          state.index.delete(term);
        } else {
          state.index.set(term, filtered);
        }
      }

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
      }

      state.totalDocs = state.docLengths.size;
      const totalLen = [...state.docLengths.values()].reduce(
        (a, b) => a + b,
        0
      );
      state.avgDocLength =
        state.totalDocs > 0 ? totalLen / state.totalDocs : 0;

      return state;
    },

    async search(
      query: ParsedQuery,
      state: FulltextState
    ): Promise<SearchResult[]> {
      if (!state) return [];
      if (query.terms.length === 0 && query.phrases.length === 0) return [];

      const docScores = new Map<AutomergeUrl, number>();
      const docMatchedTerms = new Map<AutomergeUrl, Set<string>>();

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
          docScores.set(
            posting.url,
            (docScores.get(posting.url) ?? 0) + score
          );
          let matched = docMatchedTerms.get(posting.url);
          if (!matched) {
            matched = new Set();
            docMatchedTerms.set(posting.url, matched);
          }
          matched.add(term);
        }
      }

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

    shouldCompact(stats) {
      return stats.numOps > 100_000;
    },
  };
