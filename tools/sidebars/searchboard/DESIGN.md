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
  describe?(state: S, docUrl: AutomergeUrl): Record<string, unknown> | undefined;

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
  data: Record<AutomergeUrl, unknown>;  // uniform per-doc storage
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

| ID | Version | Stored T | In-memory S | describe | filter | write |
|----|---------|----------|-------------|----------|--------|-------|
| `datatype` | 2 | `{ type: ImmutableString }` | `Map<string, Set<url>>` | `{ type }` | `type:X` | — |
| `title` | 2 | `{ title: ImmutableString }` | `TitleEntry[]` | `{ title }` | — | — |
| `fulltext` | 5 | `{ terms: Record<string, number>, totalTerms }` | Inverted index + BM25 stats | — | — | surgical diff |
| `vector` | 1 | `number[]` (embedding) | `VectorEntry[]` | — | — | — |

## Future: HAMT-Based Lazy-Loading Index

### Problem

Currently, all index data for every document in every folder must be loaded into memory at init. For large workspaces (thousands of documents), this means loading megabytes of index data upfront, which is slow and memory-intensive. Some index documents grow so large they fail to transfer entirely.

### Vision: Distributed Prefix Tree

A Hash Array Mapped Trie (HAMT) could distribute index data across many small Automerge documents, enabling on-demand loading:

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

Each leaf is a separate Automerge document containing index entries for terms in its prefix range. To search for "hello", the engine walks the trie to the leaf covering "h" and loads only that document. Documents that are never queried are never loaded.

### Key Properties

- **Lazy loading**: Only load the HAMT nodes needed to answer a query. Init becomes near-instant regardless of workspace size.
- **Automerge sync**: Each HAMT node is a regular Automerge document that syncs via the existing infrastructure. Multiple devices converge naturally.
- **Splitting**: When a leaf exceeds a size threshold, it splits into child nodes. The trie adapts to the data distribution.
- **Works for any indexer**: The HAMT structure is generic — fulltext stores term->posting lists, title stores name->url mappings, etc.

### Open Questions

- Optimal branching factor and split thresholds for Automerge doc sizes
- How to handle range queries (e.g., prefix search) efficiently across HAMT nodes
- Whether the trie should be per-indexer, per-folder, or global
- Integration with `build()` — can we lazily build in-memory state on demand?
- Garbage collection of empty HAMT nodes after document deletion

This is a significant architectural change and would require careful design. The current per-folder-per-indexer model works well for moderate workspace sizes; HAMTs become valuable at scale.
