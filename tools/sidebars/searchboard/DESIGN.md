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
│             Search Engine                   │
│  Generic framework. Manages folder trees,   │
│  heads tracking, index documents, worker    │
│  repos. Never interprets indexer data.      │
├─────────────────────────────────────────────┤
│           Indexer Plugins                   │
│  Dynamically registered. Own their data,    │
│  storage layout, queries, and metadata.     │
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

### 2. Indexer Data Ownership

Each indexer defines:
- **`index(doc, link)`** — what to extract from a document
- **`writeData(data, url, entry)` / `removeData(data, url)`** — how to persist it (the `data` field is an opaque Automerge subtree)
- **`build(dataSections)`** — how to hydrate in-memory state from persisted data
- **`update(state, url, entry)`** — incremental in-memory updates
- **`search(query, state)`** — how to query in-memory state
- **`describe(state, url)`** (optional) — per-doc metadata for UI display
- **`filter(query, state)`** (optional) — constrain search results to a subset

The engine treats all of these as opaque callbacks. A new indexer (e.g., `author`, `tag`, `language`) can be added without modifying the engine.

### 3. Index-or-Nothing

All search, metadata, and display flows go through indexes. There are no fallback paths, no side doors that bypass the indexing system. If a document is not indexed, the UI shows degraded info (truncated URL, no type badge) rather than silently fetching metadata from another source.

This principle exists because:
- Fallbacks introduce hidden state and unpredictable behavior
- They mask indexing gaps that should be visible
- They create a second code path that must be maintained and tested
- They undermine confidence in the indexing system

### 4. UI Composition

The searchboard UI composes indexer outputs for rendering. It calls `engine.describe(docUrl)` to get a merged `Record<string, unknown>` from all indexers, then picks out the fields it needs (`title`, `type`, etc.). It does not know which indexer provided which field — it just renders what's available.

## Key Interfaces

### IndexImplementation

```typescript
type IndexImplementation<T, S = any> = {
  version: number;

  // Per-doc computation (pure, no side effects)
  index(doc: unknown, link: DocLink): Promise<T>;

  // Persistence — called inside handle.change(), mutates Automerge proxy
  writeData(data: any, docUrl: AutomergeUrl, entry: T): void;
  removeData(data: any, docUrl: AutomergeUrl): void;

  // Hydration — receives data sections from ALL folder index docs
  build(dataSections: any[]): S;

  // Incremental in-memory update (null = doc removed)
  update(state: S, docUrl: AutomergeUrl, entry: T | null): S;

  // Query
  search(query: ParsedQuery, state: S): Promise<SearchResult[]>;

  // Per-doc metadata for UI display (optional)
  describe?(state: S, docUrl: AutomergeUrl): Record<string, unknown> | undefined;

  // Filter constraint for search (optional)
  filter?(query: ParsedQuery, state: S): Set<AutomergeUrl> | null;
};
```

### IndexDoc — on-disk Automerge document per (folder, indexer) pair

```typescript
type IndexDoc = {
  "@patchwork": { type: "patchwork:index-data" };
  indexerId: string;
  indexerVersion: number;
  heads: Record<AutomergeUrl, HeadsEntry>;
  data: unknown; // opaque to engine, owned by the indexer
};
```

### SearchEngine — public API

```typescript
type SearchEngine = {
  init(folderUrl, repo, onProgress?): Promise<void>;
  search(query: ParsedQuery): Promise<SearchResult[]>;
  describe(docUrl: AutomergeUrl): Record<string, unknown>;
  indexFolder(folderUrl, options?): Promise<void>;
  indexDoc(docUrl): Promise<void>;
  clearIndexes(): void;
  clearFolderIndexes(folderUrl): void;
  compactFolderIndexes(folderUrl): void;
  repairAllIndexes(): { repaired; legacy; versionFixed };
  stats(): EngineStats;
  destroy(): void;
  isIndexed(folderUrl): boolean;
  folderIndexStatus(folderUrl): FolderIndexStatus | undefined;
  versionWarning: string | null;
};
```

## Data Flow

### Initialization

1. Load indexer plugins from registry
2. Create storage-less worker repo (connected to shared worker via MessageChannel)
3. Walk folder tree from root — discover folders, build reverse lookup (docUrl -> folderUrls)
4. Load pending index documents (via worker repo to avoid main-thread blocking)
5. Check engine version and indexer versions, destroy stale indexes
6. Hydrate in-memory state: `indexer.build(collectDataSections())` for each indexer

### Search

1. Parse query into `{ terms, phrases, filters }`
2. Collect filter constraints: call `indexer.filter(query, state)` on all indexers that implement it, intersect returned sets
3. Run `indexer.search(query, state)` on all indexers in parallel
4. Merge results by doc URL: sum scores, concatenate matches
5. Apply filter constraints (exclude docs not in the allowed set)
6. Sort by score, return top N

### Indexing a Folder

1. Collect all doc links from the folder (optionally recursive)
2. Ensure index documents exist for each (folder, indexer) pair
3. Load docs in batches via worker repo
4. For each doc, for each indexer: check staleness, run `index()`, call `writeData()` + update heads
5. Sweep orphaned entries (docs removed from folder)
6. Rebuild all in-memory states

### Describe (metadata lookup)

1. For each indexer that implements `describe()`: call `describe(state, docUrl)`
2. Merge all returned records into one (later indexers overwrite earlier on key collision)
3. Return merged record to UI

## Performance Architecture

- **Worker repo**: A storage-less Automerge Repo connected to the shared worker via MessageChannelNetworkAdapter. Used for all read operations (folder walks, index doc loading, doc loading during indexing). Moves IndexedDB I/O and WASM decoding off the main thread.
- **Concurrency pool**: Index doc loading uses a concurrency pool (currently 8) with `Promise.race` to limit parallel loads.
- **Batched doc loading**: During indexing, docs are loaded in batches of 8 to avoid overwhelming the worker.
- **Yield to main**: `yieldToMain()` calls between batches to keep the UI responsive.
- **Compaction**: Optional operation to rewrite index documents without history, reducing CRDT overhead.

## Current Indexers

| ID | Describe | Filter | Data Structure |
|----|----------|--------|----------------|
| `datatype` | `{ type }` | `type:X` filter | Inverted: `{ markdown: { url1: true, ... } }` |
| `title` | `{ title }` | — | Per-doc: `{ url: { title } }` |
| `fulltext` | — | — | Inverted index: `{ terms, docTerms, docLengths }` |
| `vector` | — | — | Per-doc: `{ url: Uint8Array }` |

## Future Directions

- Additional filter indexers (e.g., `author:alice`, `tag:important`)
- Richer `describe` output for UI rendering (icons, previews)
- Query planning: engine could decide which indexers to consult based on query structure
- Cross-indexer scoring: weight indexer contributions differently
- Streaming/incremental search results
