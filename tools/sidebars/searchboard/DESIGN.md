# Searchboard — Architecture & Design

## System Overview

The searchboard is a local-first search and indexing system built on Automerge. It consists of three layers:

```
┌─────────────────────────────────────────────┐
│             Searchboard UI                  │
│  Composes indexer outputs for rendering.    │
│  Knows which fields it wants (title, type). │
│  Never bypasses the indexing system.        │
├─────────────────────────────────────────────┤
│          IndexEngine (class)                │
│  Generic framework. Manages folder trees,   │
│  heads tracking, index documents, worker    │
│  repos. Never interprets indexer data.      │
├─────────────────────────────────────────────┤
│           Indexer Plugins                   │
│  Dynamically registered via plugin registry.│
│  Own their data, storage layout, queries,   │
│  and metadata.                              │
│  (datatype, title, fulltext, vector, ...)   │
└─────────────────────────────────────────────┘
```

## Core Principles

### 1. Engine Genericity

The engine is a framework, not a domain model. It orchestrates initialization, indexing, and search across all registered indexers. It never inspects or interprets the `data` field of index documents, never references indexers by ID, and never reaches into folder document structure for metadata.

The engine's responsibilities:

- Walk the folder tree, discover documents
- Track document staleness via heads
- Create and manage index documents (one per folder-indexer pair)
- Delegate indexing, storage, querying, filtering, and metadata to indexers
- Merge and rank search results from multiple indexers

### 2. Uniform Per-Doc Storage

All indexers use the same storage model: `indexDoc.data[docUrl] = T` where `T` is the indexer's raw data type. The engine handles creation, deletion, and heads tracking uniformly. Indexers define `extract()` to produce `T` and optionally `write()` to surgically update the Automerge proxy instead of wholesale replacement.

Complex data structures (inverted indexes, IDF tables) are built in-memory by `build()` and maintained incrementally by `update()`. The stored form is simple and Automerge-friendly; the in-memory form is optimized for queries.

### 3. Index-or-Nothing

All search, metadata, and display flows go through indexes. There are no fallback paths, no side doors that bypass the indexing system. If a document is not indexed, the UI shows degraded info (truncated URL, no type badge) rather than silently fetching metadata from another source.

### 4. UI Composition

The searchboard UI composes indexer outputs for rendering. It calls `engine.describe(docUrl)` to get a merged `Record<string, unknown>` from all indexers, then picks out the fields it needs (`title`, `type`, etc.). It does not know which indexer provided which field.

## Key Interfaces

### Indexer<T, S>

```typescript
type Indexer<T, S = unknown> = {
  version: number;

  // Extract data from a document — stored as indexDoc.data[docUrl]
  extract(doc: unknown, meta: DocMeta, signal?: AbortSignal): Promise<T | null>;

  // Hydrate in-memory state from all stored entries across folders
  build(entries: Iterable<[AutomergeUrl, T]>): S;

  // Incremental in-memory update (null = doc removed)
  update(state: S, docUrl: AutomergeUrl, entry: T | null): S;

  // Query in-memory state
  search(query: ParsedQuery, state: S): Promise<SearchResult[]>;

  // Surgical Automerge write: mutate stored proxy to match fresh data.
  // If absent, engine does wholesale replacement (fine for small data).
  write?(stored: any, fresh: T): void;

  // Filter constraint for search (optional)
  filter?(query: ParsedQuery, state: S): Set<AutomergeUrl> | null;

  // Per-doc metadata for UI display (optional)
  describe?(
    state: S,
    docUrl: AutomergeUrl
  ): Record<string, unknown> | undefined;

  // Self-compaction trigger (optional)
  shouldCompact?(stats: CompactStats): boolean;
};
```

Indexer IDs come from the plugin registry — `id` is not a field on the interface.

### IndexDoc — on-disk Automerge document per (folder, indexer) pair

```typescript
type IndexDoc = {
  "@patchwork": { type: "patchwork:index-data" };
  indexerId: string;
  indexerVersion: number;
  heads: Record<AutomergeUrl, HeadsEntry>;
  data: Record<AutomergeUrl, unknown>; // uniform per-doc storage
};
```

### IndexEngine — public API

```typescript
class IndexEngine {
  init(rootUrl, repo, onProgress?): Promise<void>;
  destroy(): void;

  search(query: string | ParsedQuery): Promise<SearchResult[]>;
  describe(docUrl): Record<string, unknown>;

  indexFolder(folderUrl, options?): Promise<void>;
  indexDoc(docUrl): Promise<void>;

  clearAll(): void;
  clearFolder(folderUrl): void;
  compactFolder(folderUrl): void;
  compactAll(): number;

  clearFailedIndex(folderUrl, indexerId): void;
  clearAllFailedIndexes(): number;

  stats(): EngineStats;
  folderStatus(folderUrl): FolderStatus | undefined;

  readonly versionWarning: string | null;
  reindexLoop: { start(); stop(); isRunning() };
}
```

## Data Flow

### Initialization

1. Load indexer plugins from registry
2. Create storage-less worker repo (connected to shared worker via MessageChannel)
3. Walk folder tree from root — discover folders, build reverse lookup (docUrl -> folderUrls)
4. Load pending index documents (parallel, with timeout)
5. Check engine version and indexer versions, destroy stale indexes
6. Hydrate in-memory state: `indexer.build(collectEntries())` for each indexer

### Search

1. Parse query into `{ terms, phrases, filters }`
2. Collect filter constraints: call `indexer.filter(query, state)` on all indexers, intersect returned sets
3. Run `indexer.search(query, state)` on all indexers in parallel
4. Merge results by doc URL: sum scores, concatenate matches
5. Apply filter constraints
6. Sort by score, return top 50

### Indexing a Document (`indexOneDoc`)

For each indexer:

1. Check staleness via heads — skip if fully up to date
2. Call `indexer.extract(doc, meta)` to produce fresh data `T`
3. Compare with stored data — if unchanged AND heads match, skip `change()` entirely
4. Inside `handle.change()`:
   - If indexer has `write()` and stored data exists: call `write(stored, fresh)` for surgical update
   - Otherwise: wholesale replace `d.data[docUrl] = data`
   - Update heads tracking
5. If data changed: call `indexer.update(state, docUrl, data)` for incremental in-memory update

### Heads Tracking

Each entry in `indexDoc.heads[docUrl]` stores:

- `current`: the heads at the time of last indexing
- `past`: all heads ever seen (used to skip docs that haven't changed)

`applyHeadsUpdate` merges old current into past, records new heads in past, and only replaces `current` if the heads actually differ (avoids redundant Automerge ops).

## Performance Architecture

- **Worker repo**: A storage-less Automerge Repo connected to the shared worker via MessageChannelNetworkAdapter. Used for all read operations. Moves IndexedDB I/O and WASM decoding off the main thread.
- **Surgical writes**: Indexers can implement `write()` to diff old vs new data and apply only granular Automerge mutations, dramatically reducing op count (e.g., ~5-10 ops for a minor edit vs ~1600 for wholesale replacement).
- **No-op skipping**: If extracted data is unchanged and heads match, the `change()` call is skipped entirely — zero ops.
- **Heads dedup**: `applyHeadsUpdate` only replaces `entry.current` when heads actually differ.
- **Yield to main**: `yieldToMain()` calls between documents to keep the UI responsive.
- **Compaction**: Self-compaction via `shouldCompact()` rewrites index documents without history.

## Text Extraction & Caps

Text extraction (`text-extraction.ts`) uses typed JSONPath rules for known document types and a recursive string walker as fallback. Multiple layers of protection prevent oversized index entries:

- Input text capped at 100KB (~18,000 words)
- Unique terms capped at 1,000 per document
- Tokens longer than 25 characters are skipped
- `data:` URI strings are skipped in the fallback extractor

## Current Indexers

| ID         | Version | Stored T                 | In-memory S                                                          | describe    | filter   | write         |
| ---------- | ------- | ------------------------ | -------------------------------------------------------------------- | ----------- | -------- | ------------- |
| `datatype` | 3       | `ImmutableString`        | `{ typeToUrls: Map<string, Set<url>>, docToType: Map<url, string> }` | `{ type }`  | `type:X` | —             |
| `title`    | 3       | `ImmutableString`        | `Map<url, TitleEntry>`                                               | `{ title }` | —        | —             |
| `fulltext` | 6       | `Record<string, number>` | Inverted index + reverse index + BM25 stats                          | —           | —        | surgical diff |

## Automerge Scaling Characteristics

Understanding Automerge's cost model is essential for index design decisions.

**Every Automerge map key has CRDT overhead.** Each key in a map carries metadata for conflict resolution, actor IDs, and logical timestamps. 1000 term-count entries = 1000 sets of CRDT metadata, not just 1000 numbers.

**History is append-only.** Every `change()` call appends to the document's history. A "single op" that replaces a large blob is NOT cheaper than many small ops — it adds the entire blob's worth of data to the history. Replacing a 50KB JSON string "in one op" adds 50KB to the history each time, whereas surgically changing 5 individual number values adds only those 5 small ops. The surgical approach wins on total history size when only a few values change (which is the common case for index updates).

**Compaction erases history but creates a new document.** Compaction rewrites the doc without history, resetting the op count. But it produces a new Automerge URL, so all references must be updated. Frequent compaction = frequent URL churn.

**Sync cost scales with doc size.** Larger docs take longer to sync. A 32MB fulltext index doc will fail to transfer entirely over slow connections. Many small docs are better than few large docs for sync reliability.

**Implications for index storage:**

- Prefer flat, per-doc-keyed storage (`data[docUrl] = T`) over deeply nested structures
- Use `ImmutableString` for values that change atomically (titles, types, URLs) — avoids collaborative text CRDT overhead
- Use surgical `write()` for data with many keys where only a few change per update (fulltext term counts)
- Never store large serialized blobs (JSON strings, base64) thinking "it's one op" — the history cost is proportional to blob size, not op count
- Keep individual index docs small enough to sync reliably (<1MB is a good target)

## Future Directions

### The Problem with the Current Architecture

The current system has three fundamental limitations:

1. **Full local indexing doesn't scale.** Every document in every folder must be indexed and loaded into memory at init. For 775 docs the fulltext index is ~880KB with 165k ops. At thousands of docs this becomes untenable — some index docs already grow too large to transfer.

2. **Folder-scoped indexes duplicate work.** A document in 5 folders gets indexed 5 times. Expensive operations (vector embeddings, text extraction) are repeated unnecessarily. Folders are an organizational concept, not a natural boundary for indexing.

3. **No sharing of indexing work between peers.** Each client independently indexes every document. If one device already computed an embedding, other devices redo the same work. There's no mechanism to share derived index data.

### Per-User Forward Index + Set Reconciliation

An alternative to the current per-folder model and to merging inverted indexes (term → docs) is a **per-user forward index** (doc → all index data). Each user maintains a flat map:

```
UserIndex = {
  [docUrl]: {
    heads: <version indexed>,
    title, type,
    terms: { "lasagna": [0, 47, 203], ... },  // positional for phrase search
    embedding: [0.12, -0.34, ...],
  }
}
```

At query time, the inverted index is built in-memory from whichever forward entries you have (yours + received from peers). Collection statistics (IDF, avg doc length) are computed from the merged set.

**Why forward instead of inverted?** Storing terms as map keys means 1000 keys per user with full CRDT history per key — expensive (see "Automerge Scaling Characteristics" above). A forward index stores one entry per doc, and the per-doc entry is a self-contained blob that can live outside Automerge entirely (IndexedDB, SQLite, a custom sync layer). The inverted structure only exists in memory, where it's cheap.

**Set reconciliation between peers.** Each user's index is a set of `(docUrl, heads)` pairs. Two peers can efficiently find what needs syncing:

1. **Discover overlap** — exchange Bloom filters of docUrls. Each side locally computes the probable intersection. Cost: O(n) bits, 1 round trip. For 775 docs at 1% false positive rate, ~1KB each.
2. **Reconcile the overlap** — run key-value reconciliation (Negentropy/IBLT) only on the intersection, comparing heads. Cost: O(d_stale \* log(|intersection|)) where d_stale is the number of stale entries.
3. **Exchange data** — transfer the actual index entries for stale/missing docs.

This means expensive work (vector embeddings, text extraction) is shared across the network — one person indexes, everyone benefits. The reconciliation payload is just forward index entries, not full Automerge documents with their history.

**No folders as index boundary.** The index is per-user, not per-folder. A document appears once regardless of how many folders it's in. The "collection" is simply "all docs this user has access to." The account doc (or equivalent) defines the scope.

**Privacy.** Your index only contains entries for docs you have access to. Reconciliation only exchanges entries for mutually-known docs (the Bloom filter intersection). Merging never leaks private documents.

**This data maybe doesn't belong in Automerge.** Index entries are derived data — deterministically computable from source docs. You don't need CRDT conflict resolution for derived data; you need efficient bulk storage + a purpose-built sync protocol. Automerge's per-key CRDT metadata and change history are overhead with no benefit here.

### Relation to PVH's Merged-Inverted-Index Proposal

Peter's proposal stores an inverted index directly as an Automerge doc (`{ "lasagna": [cursor1, cursor2, ...] }`) and merges users' indexes via Automerge merge. This is elegant — Automerge's list merge gives union-of-postings naturally, and using Automerge cursors for positions means they survive edits to the source document.

The forward index approach differs in where the merge happens: Peter merges at the storage level (Automerge merge of inverted index docs), the forward approach merges at query time (combine forward entries from multiple users, build inverted index in-memory). The tradeoff:

- Peter's: merge once, query many times. But term-key CRDT overhead is high, and collection statistics (IDF) don't merge meaningfully.
- Forward: build at query time, lighter storage. But every query pays the build cost (mitigated by caching / incremental update, which we already do).

The cursor/ref idea from Peter's proposal is independently valuable — it could be used within the forward index's positional data to make positions edit-surviving.

### Progressive Refinement / Best-Effort Local Search

The system should not require the full index to be useful. A spectrum of index fidelity:

```
Most compact                                              Most precise
    |                                                          |
    v                                                          v
 Bloom filter    →  Top-K terms    →  Full term counts  →  Positional index
 "probably has       "BM25 for          "BM25 for any       "phrase search"
  this term"          common queries"    query"
 ~1KB/doc            ~2-5KB/doc         ~10-50KB/doc         ~50-200KB/doc
```

Each level requires more data but gives better answers. Design goal: the compact representation is small enough to keep locally for every doc (offline search on a plane), with richer data fetched on demand.

**Candidate compact representations:**

- **Bloom filters** (~1KB/doc at 1% false positive): answers "does this doc probably contain term X?" for any term. Very compact, CRDT-friendly (union = bitwise OR). Can't do scoring, but can rapidly narrow candidates.
- **Count-Min Sketch** (~2-4KB/doc): like a Bloom filter but for approximate counts. Enables approximate BM25 scoring locally. Bounded error, no false negatives.
- **Top-K terms**: store only the 50-100 most distinctive terms per doc. Good for common queries, falls off for rare terms.

### HAMT-Based Lazy-Loading

A Hash Array Mapped Trie (HAMT) could distribute index data across many small documents, enabling on-demand loading:

```
                    ┌─────────────┐
                    │  Root HAMT  │
                    │  (prefixes) │
                    └──────┬──────┘
                ┌──────────┼──────────┐
                ▼          ▼          ▼
          ┌─────────┐┌─────────┐┌─────────┐
          │ a-f ...  ││ g-m ... ││ n-z ... │
          │ (leaf)   ││ (leaf)  ││ (leaf)  │
          └─────────┘└─────────┘└─────────┘
```

Each leaf contains index entries for terms in its prefix range. To search for "hello", load only the "h" leaf. Documents never queried are never loaded. Init becomes near-instant regardless of workspace size. Could work with or without Automerge as the leaf storage format.

### Bitemporal Indexing

Index entries have two relevant time dimensions: the **document time** (which version of the source doc was indexed) and the **index time** (when the index entry was computed). These diverge when a document is edited but not yet re-indexed, or when a peer's index entry was computed at a different document version than what you currently have. A bitemporal model would let the system reason about index freshness, prioritize re-indexing, and answer questions like "show me results as of last Tuesday."

### Prior Art & References

- **Positional inverted indexes**: Manning, Raghavan, Schütze, [_Introduction to Information Retrieval_](https://nlp.stanford.edu/IR-book/), Ch. 2.4
- **Set reconciliation**: [Negentropy](https://github.com/hoytech/negentropy) (range-based, used by Nostr); Eppstein et al., [Difference Digests](https://dl.acm.org/doi/10.1145/2018436.2018462) (IBLTs)
- **P2P search**: Cuenca-Acuna et al., [PlanetP](https://dl.acm.org/doi/10.1145/776985.776995) (gossip + Bloom filter summaries)
- **Federated search**: CORI algorithm for merging ranked results from independent indexes
- **Mergeable data types**: Kaki et al., [MRDTs](https://dl.acm.org/doi/10.1145/3360580) (formal framework for merge semantics)
- **CouchDB views**: Map/reduce views over documents, incrementally maintained — conceptually similar to `extract()` → forward index entry

### Open Questions

- **Trust**: if you receive a peer's index entry, how do you verify it was computed correctly?
- **Collection statistics**: BM25 IDF values depend on which entries you've merged. Two users with different merged views rank differently. Is that acceptable?
- **Index types bundling**: do all index types (fulltext + embedding + title) ship together per doc, or can you receive just embeddings from one peer and fulltext from another?
- **GC**: how are index entries for deleted or revoked-access documents cleaned up?
- **Cursors vs integers**: could Automerge cursors replace integer positions for edit-surviving phrase search? What's the cost?
- **Storage backend**: if index data leaves Automerge, what replaces it? IndexedDB? SQLite via OPFS? A custom binary format?
