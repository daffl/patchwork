import type { AutomergeUrl } from "@automerge/automerge-repo";
import type {
  Indexer,
  DocMeta,
  ParsedQuery,
  SearchResult,
} from "../search/types.ts";
import { extractText } from "../search/text-extraction.ts";

const MAX_TEXT_BYTES = 100_000;
const MAX_UNIQUE_TERMS = 1000;
const MAX_TOKEN_LENGTH = 25;

type FulltextData = Record<string, number>;

type Posting = { url: AutomergeUrl; count: number };

type FulltextState = {
  index: Map<string, Posting[]>;
  docTerms: Map<AutomergeUrl, string[]>;
  docLengths: Map<AutomergeUrl, number>;
  avgDocLength: number;
  totalDocs: number;
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && t.length <= MAX_TOKEN_LENGTH);
}

function buildTermCounts(tokens: string[]): FulltextData {
  const counts: FulltextData = Object.create(null);
  let unique = 0;
  for (const term of tokens) {
    if (counts[term]) {
      counts[term]++;
    } else {
      if (unique >= MAX_UNIQUE_TERMS) continue;
      counts[term] = 1;
      unique++;
    }
  }
  return counts;
}

function sumCounts(data: FulltextData): number {
  let total = 0;
  for (const v of Object.values(data)) total += v;
  return total;
}

function recomputeAvgDocLength(docLengths: Map<AutomergeUrl, number>): number {
  if (docLengths.size === 0) return 0;
  let total = 0;
  for (const v of docLengths.values()) total += v;
  return total / docLengths.size;
}

// ── Scoring ──

function bm25Score(
  tf: number,
  df: number,
  docLen: number,
  avgDocLen: number,
  totalDocs: number,
  k1 = 1.5,
  b = 0.75,
): number {
  const idf = Math.log((totalDocs - df + 0.5) / (df + 0.5) + 1);
  const tfNorm =
    (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / avgDocLen)));
  return idf * tfNorm;
}

export const fulltextIndexer: Indexer<FulltextData, FulltextState> = {
  version: 6,

  async extract(doc: unknown, meta: DocMeta): Promise<FulltextData> {
    let text = extractText(doc, meta.type);
    if (text.length > MAX_TEXT_BYTES) text = text.slice(0, MAX_TEXT_BYTES);
    return buildTermCounts(tokenize(text));
  },

  write(stored: any, fresh: FulltextData): void {
    for (const [term, count] of Object.entries(fresh)) {
      if (stored[term] !== count) stored[term] = count;
    }
    for (const term of Object.keys(stored)) {
      if (!(term in fresh)) delete stored[term];
    }
  },

  build(entries: Iterable<[AutomergeUrl, FulltextData]>): FulltextState {
    const index = new Map<string, Posting[]>();
    const docTerms = new Map<AutomergeUrl, string[]>();
    const docLengths = new Map<AutomergeUrl, number>();

    for (const [url, data] of entries) {
      const terms = Object.keys(data);
      docTerms.set(url, terms);
      docLengths.set(url, sumCounts(data));
      for (const term of terms) {
        let postings = index.get(term);
        if (!postings) { postings = []; index.set(term, postings); }
        postings.push({ url, count: data[term] });
      }
    }

    return {
      index,
      docTerms,
      docLengths,
      avgDocLength: recomputeAvgDocLength(docLengths),
      totalDocs: docLengths.size,
    };
  },

  update(
    state: FulltextState,
    docUrl: AutomergeUrl,
    entry: FulltextData | null,
  ): FulltextState {
    const oldTerms = state.docTerms.get(docUrl);
    if (oldTerms) {
      for (const term of oldTerms) {
        const postings = state.index.get(term);
        if (!postings) continue;
        const filtered = postings.filter((p) => p.url !== docUrl);
        if (filtered.length === 0) state.index.delete(term);
        else state.index.set(term, filtered);
      }
      state.docTerms.delete(docUrl);
    }
    state.docLengths.delete(docUrl);

    if (entry) {
      const terms = Object.keys(entry);
      state.docTerms.set(docUrl, terms);
      state.docLengths.set(docUrl, sumCounts(entry));
      for (const term of terms) {
        let postings = state.index.get(term);
        if (!postings) { postings = []; state.index.set(term, postings); }
        postings.push({ url: docUrl, count: entry[term] });
      }
    }

    state.totalDocs = state.docLengths.size;
    state.avgDocLength = recomputeAvgDocLength(state.docLengths);
    return state;
  },

  async search(
    query: ParsedQuery,
    state: FulltextState,
    allowedDocs?: Set<AutomergeUrl> | null,
  ): Promise<SearchResult[]> {
    if (!state) return [];
    if (query.terms.length === 0 && query.phrases.length === 0) return [];

    const docScores = new Map<AutomergeUrl, number>();
    const docMatchedTerms = new Map<AutomergeUrl, string[]>();

    const allQueryTerms = [
      ...query.terms.map((t) => t.toLowerCase()),
      ...query.phrases.flatMap((p) => tokenize(p)),
    ];
    const uniqueTerms = [...new Set(allQueryTerms)];

    for (const term of uniqueTerms) {
      const postings = state.index.get(term);
      if (!postings) continue;
      const df = postings.length;
      for (const posting of postings) {
        if (allowedDocs && !allowedDocs.has(posting.url)) continue;
        const score = bm25Score(
          posting.count, df,
          state.docLengths.get(posting.url) ?? 0,
          state.avgDocLength, state.totalDocs,
        );
        docScores.set(posting.url, (docScores.get(posting.url) ?? 0) + score);
        const matched = docMatchedTerms.get(posting.url);
        if (matched) matched.push(term);
        else docMatchedTerms.set(posting.url, [term]);
      }
    }

    let maxScore = 0.001;
    for (const s of docScores.values()) {
      if (s > maxScore) maxScore = s;
    }

    const results: SearchResult[] = [];
    for (const [docUrl, score] of docScores) {
      const matched = docMatchedTerms.get(docUrl);
      results.push({
        docUrl,
        score: score / maxScore,
        matches: [{ field: "fulltext", snippet: matched ? matched.join(", ") : undefined }],
      });
    }
    return results;
  },

  shouldCompact(stats) {
    return stats.numOps > 100_000;
  },
};
