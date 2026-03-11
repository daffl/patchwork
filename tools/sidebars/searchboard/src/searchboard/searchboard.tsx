/// <reference path="../patchwork-view.d.ts" />
import {
  makeDocumentProjection,
  useDocument,
} from "@automerge/automerge-repo-solid-primitives";

type TinyPatchworkAccountDoc = {
  rootFolderUrl: AutomergeUrl;
  moduleSettingsUrl: AutomergeUrl;
  contactUrl: AutomergeUrl;
};

import type { PatchworkToolProps } from "../types.ts";
import { searchQuery, setSearchQuery, setFilter } from "./state.ts";
import CreateNew from "./create-new.tsx";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";
import { createOpenEvent } from "./events.ts";
import { SearchIcon, SquareLibraryIcon, PackageIcon, SettingsIcon } from "./icons.tsx";
import { DocumentList } from "./document-list/document-list.tsx";
import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { OpenDocumentEventDetail } from "@inkandswitch/patchwork-elements";
import { useSubscribe } from "@inkandswitch/subscribables-solid";
import { $selectedDocUrls } from "@inkandswitch/annotations-selection";
import { createSignal, createEffect, Show, For, onCleanup } from "solid-js";
import { handleFilesDrop } from "./document-list/file-drop.ts";
import {
  createSearchEngine,
  type SearchEngine,
  type EngineStats,
  type InitProgress,
} from "../search/engine.ts";
import { parseQuery, getQuerySpans, type QuerySpan } from "../search/query-parser.ts";
import type { SearchResult } from "../search/types.ts";

export function Searchboard(
  props: PatchworkToolProps<TinyPatchworkAccountDoc | FolderDoc>
) {
  const doc = makeDocumentProjection(props.handle);
  const [folder, folderHandle] = useDocument<FolderDoc>(
    () => ("rootFolderUrl" in doc ? doc.rootFolderUrl : props.handle.url),
    props
  );

  const moduleSettingsUrl = () =>
    "moduleSettingsUrl" in doc ? doc.moduleSettingsUrl : undefined;
  const accountDocUrl = () => props.handle.url;
  const contactUrl = () => ("contactUrl" in doc ? doc.contactUrl : undefined);
  const selectedDocUrls = useSubscribe($selectedDocUrls);

  function open(detail: OpenDocumentEventDetail) {
    props.element.dispatchEvent(createOpenEvent(detail));
  }

  const [isDraggingFile, setIsDraggingFile] = createSignal(false);
  const [listScrolled, setListScrolled] = createSignal(false);
  const [searchResults, setSearchResults] = createSignal<SearchResult[]>([]);
  const [indexingProgress, setIndexingProgress] = createSignal<{
    current: number;
    total: number;
  } | null>(null);
  const [indexingStatus, setIndexingStatus] = createSignal<string>("");
  const [engineReady, setEngineReady] = createSignal(false);
  const [versionWarning, setVersionWarning] = createSignal<string | null>(null);
  const [reindexLoopRunning, setReindexLoopRunning] = createSignal(false);
  const [initProgress, setInitProgress] = createSignal<InitProgress | null>(
    null
  );
  const [showIndexPanel, setShowIndexPanel] = createSignal(false);
  const [debugStats, setDebugStats] = createSignal<EngineStats | null>(null);

  const isAccount = () => "rootFolderUrl" in doc;
  const isSearchMode = () => searchQuery().trim().length > 0;

  // ── Contenteditable search input helpers ──

  let searchEl: HTMLDivElement | undefined;

  function getCursorOffset(el: HTMLElement): number {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return -1;
    const range = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.startContainer, range.startOffset);
    return pre.toString().length;
  }

  function setCursorOffset(el: HTMLElement, offset: number): void {
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    let cur = 0;
    function walk(node: Node): boolean {
      if (node.nodeType === Node.TEXT_NODE) {
        const len = node.textContent?.length ?? 0;
        if (cur + len >= offset) {
          range.setStart(node, offset - cur);
          range.collapse(true);
          return true;
        }
        cur += len;
      } else {
        for (const child of node.childNodes) {
          if (walk(child)) return true;
        }
      }
      return false;
    }
    if (walk(el)) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function escapeHTML(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function buildHighlightHTML(text: string, spans: QuerySpan[]): string {
    if (!text) return "";
    if (spans.length === 0) return escapeHTML(text);
    let html = "";
    let cursor = 0;
    for (const span of spans) {
      if (span.start > cursor) {
        html += escapeHTML(text.slice(cursor, span.start));
      }
      html += `<span class="dsl-${span.type}">${escapeHTML(text.slice(span.start, span.end))}</span>`;
      cursor = span.end;
    }
    if (cursor < text.length) {
      html += escapeHTML(text.slice(cursor));
    }
    return html;
  }

  function handleSearchInput() {
    const el = searchEl;
    if (!el) return;
    const text = el.textContent ?? "";
    const offset = getCursorOffset(el);

    setSearchQuery(text);
    setFilter(text.toLowerCase());

    const spans = getQuerySpans(text);
    el.innerHTML = buildHighlightHTML(text, spans);

    if (offset >= 0) setCursorOffset(el, offset);
  }

  function handleSearchPaste(e: ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain") ?? "";
    document.execCommand("insertText", false, text);
  }

  function handleSearchKeyDown(e: KeyboardEvent) {
    if (e.key === "Enter") e.preventDefault();
  }


  // engine lifecycle
  let engine: SearchEngine | undefined;
  let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;

  createEffect(() => {
    const rootUrl =
      "rootFolderUrl" in doc
        ? (doc.rootFolderUrl as AutomergeUrl)
        : props.handle.url;

    if (!rootUrl) return;

    engine = createSearchEngine();
    engine
      .init(rootUrl, props.repo, (progress) => setInitProgress(progress))
      .then(() => {
        setEngineReady(true);
        setInitProgress(null);
        setVersionWarning(engine?.versionWarning ?? null);
        setDebugStats(engine?.stats() ?? null);
      });

    onCleanup(() => {
      engine?.destroy();
      engine = undefined;
      setEngineReady(false);
    });
  });

  // debounced search
  createEffect(() => {
    const q = searchQuery();
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);

    if (!q.trim()) {
      setSearchResults([]);
      return;
    }

    searchDebounceTimer = setTimeout(async () => {
      if (!engine) return;
      const parsed = parseQuery(q);
      const results = await engine.search(parsed);
      setSearchResults(results);
    }, 150);
  });

  // listen for patchwork:open-document to trigger indexDoc
  let indexDocDebounceTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(() => {
    if (!engineReady()) return;

    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.url || !engine) return;

      if (indexDocDebounceTimer) clearTimeout(indexDocDebounceTimer);
      indexDocDebounceTimer = setTimeout(() => {
        engine?.indexDoc(detail.url);
      }, 5000);
    };

    props.element.addEventListener("patchwork:open-document", handler);
    onCleanup(() =>
      props.element.removeEventListener("patchwork:open-document", handler)
    );
  });

  const isIndexing = () => indexingProgress() !== null;

  async function handleIndexFolder(folderUrl?: AutomergeUrl, options?: { recursive?: boolean }) {
    if (!engine || isIndexing()) return;
    const url =
      folderUrl ||
      ("rootFolderUrl" in doc
        ? (doc.rootFolderUrl as AutomergeUrl)
        : props.handle.url);
    const recursive = options?.recursive ?? true;
    setIndexingProgress({ current: 0, total: 0 });
    setIndexingStatus("");
    try {
      await engine.indexFolder(url, {
        recursive,
        onProgress: (current, total) => {
          setIndexingProgress({ current, total });
        },
      });
      setIndexingProgress(null);
      setIndexingStatus("Done!");
      setDebugStats(engine?.stats() ?? null);
      setTimeout(() => setIndexingStatus(""), 2000);
    } catch (e) {
      setIndexingProgress(null);
      setIndexingStatus(`Error: ${e}`);
      setTimeout(() => setIndexingStatus(""), 5000);
    }
  }

  function closeSidebar() {
    let root: Document | ShadowRoot = props.element.getRootNode() as
      | Document
      | ShadowRoot;
    if (root instanceof ShadowRoot) {
      root = root.host.getRootNode() as Document | ShadowRoot;
    }
    const toggles = root.querySelectorAll(".sidebar-toggle");
    (toggles[0] as HTMLElement)?.click();
  }

  return (
    <aside class="sideboard">
      <Show when={isAccount()}>
        <button
          class="sideboard-close-button"
          onClick={closeSidebar}
          title="Close account sidebar"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M9 3v18" />
          </svg>
        </button>
      </Show>
      <header class="sideboard-header">
        <CreateNew
          changeFolder={(fn) => folderHandle()?.change(fn)}
          repo={props.repo}
          hive={props.element.hive}
          open={open}
        />
      </header>

      <Show when={versionWarning()}>
        <div class="searchboard__version-warning">
          {versionWarning()}
        </div>
      </Show>

      <Show when={showIndexPanel() && isAccount()}>
        <div class="searchboard__panel">
          <div class="searchboard__panel-stats">
            <Show
              when={debugStats()}
              fallback={<span>Engine not ready</span>}
            >
              {(stats) => (
                <span>
                  {stats().indexedFolders}/{stats().folders} folders &middot;{" "}
                  {stats().indexers} indexers &middot;{" "}
                  {stats().trackedDocs} docs
                  <Show when={stats().malformedFolders > 0}>
                    {" "}&middot; <span class="searchboard__panel-warning">{stats().malformedFolders} malformed</span>
                  </Show>
                  <Show when={stats().failedIndexCount > 0}>
                    {" "}&middot; <span class="searchboard__panel-error">{stats().failedIndexCount} failed</span>
                  </Show>
                </span>
              )}
            </Show>
          </div>
          <Show when={indexingStatus()}>
            <div class="searchboard__panel-status">
              {indexingStatus()}
            </div>
          </Show>
          <div class="searchboard__panel-actions">
            <button
              class="searchboard__panel-button"
              onClick={() => handleIndexFolder()}
              disabled={isIndexing() || !!versionWarning()}
            >
              <Show when={isIndexing()} fallback="Reindex All">
                Reindexing {indexingProgress()!.current}/
                {indexingProgress()!.total}…
              </Show>
            </button>
            <Show when={debugStats()?.malformedFolders}>
              <button
                class="searchboard__panel-button"
                onClick={() => {
                  const result = engine?.repairAllIndexes();
                  if (result) {
                    setIndexingStatus(`Repaired ${result.repaired} folders`);
                    setTimeout(() => setIndexingStatus(""), 3000);
                  }
                  setDebugStats(engine?.stats() ?? null);
                }}
                disabled={isIndexing()}
              >
                Repair malformed
              </button>
            </Show>
            <Show when={debugStats()?.failedIndexCount}>
              <button
                class="searchboard__panel-button searchboard__panel-button--danger"
                onClick={() => {
                  const cleared = engine?.clearAllFailedIndexes() ?? 0;
                  setIndexingStatus(`Cleared ${cleared} failed index(es) — reindex to rebuild`);
                  setTimeout(() => setIndexingStatus(""), 4000);
                  setDebugStats(engine?.stats() ?? null);
                }}
                disabled={isIndexing()}
              >
                Clear {debugStats()!.failedIndexCount} failed index{debugStats()!.failedIndexCount !== 1 ? "es" : ""}
              </button>
            </Show>
            <button
              class="searchboard__panel-button searchboard__panel-button--danger"
              onClick={() => {
                engine?.clearIndexes();
                setDebugStats(engine?.stats() ?? null);
              }}
              disabled={isIndexing()}
            >
              Clear all indexes
            </button>
            <button
              class="searchboard__panel-button"
              classList={{ "searchboard__panel-button--active": reindexLoopRunning() }}
              onClick={() => {
                if (reindexLoopRunning()) {
                  engine?.stopReindexLoop();
                } else {
                  engine?.startReindexLoop();
                }
                setReindexLoopRunning(engine?.isReindexLoopRunning() ?? false);
              }}
              disabled={isIndexing() || !engineReady()}
            >
              {reindexLoopRunning() ? "Stop reindex loop" : "Start reindex loop"}
            </button>
          </div>
        </div>
      </Show>

      <div class="sideboard__search-and-list" classList={{ "sideboard__search-and-list--scrolled": listScrolled() }}>
        <div class="sideboard__filter-container">
          <SearchIcon />
          <div
            ref={searchEl}
            class="sideboard__filter"
            contentEditable={!initProgress()}
            role="textbox"
            aria-label="Search"
            data-placeholder={
              initProgress()
                ? initProgress()!.phase === "folders"
                  ? "Loading folders…"
                  : `Loading indexes ${initProgress()!.loaded}/${initProgress()!.total}`
                : 'Search (type:markdown, "exact")'
            }
            onInput={handleSearchInput}
            onPaste={handleSearchPaste}
            onKeyDown={handleSearchKeyDown}
          />
          <Show when={isAccount()}>
            <button
              class="searchboard__index-toggle"
              classList={{ "searchboard__index-toggle--active": showIndexPanel() }}
              onClick={() => setShowIndexPanel(!showIndexPanel())}
              title="Index management"
            >
              <SquareLibraryIcon />
            </button>
          </Show>
        </div>

      <Show
        when={isSearchMode() && searchResults().length > 0}
        fallback={
          <nav
            class="sideboard__doclist"
            classList={{
              "sideboard__doclist--drag-over": isDraggingFile(),
            }}
            role="tree"
            aria-multiselectable="true"
            onScroll={(event) => {
              setListScrolled((event.currentTarget as HTMLElement).scrollTop > 0);
            }}
            onDragOver={(event: DragEvent) => {
              if (event.dataTransfer?.types.includes("Files")) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
                setIsDraggingFile(true);
              }
            }}
            onDragLeave={(event: DragEvent) => {
              const related = event.relatedTarget as Element;
              if (
                !related ||
                !(event.currentTarget as Element).contains(related)
              ) {
                setIsDraggingFile(false);
              }
            }}
            onDrop={(event: DragEvent) => {
              event.preventDefault();
              setIsDraggingFile(false);
              const files = event.dataTransfer?.files;
              if (files && files.length > 0 && folderHandle()) {
                const folderDoc = folderHandle()!.doc();
                const insertIndex = folderDoc?.docs?.length || 0;
                handleFilesDrop(
                  files,
                  folderHandle()!,
                  props.repo,
                  "inside",
                  insertIndex
                );
              }
            }}
          >
            <DocumentList
              depth={0}
              repo={props.repo}
              docs={folder()?.docs}
              handle={folderHandle.latest!}
              open={open}
              hive={props.element.hive}
              selectedDocUrls={(selectedDocUrls() as AutomergeUrl[]) ?? []}
              element={props.element}
              rootFolderHandle={folderHandle.latest!}
              engineReady={engineReady()}
              getFolderIndexStatus={engineReady() ? (url: AutomergeUrl) => engine?.folderIndexStatus(url) : undefined}
              onIndexFolder={(url: AutomergeUrl) => handleIndexFolder(url, { recursive: false })}
              onIndexFolderRecursive={(url: AutomergeUrl) => handleIndexFolder(url, { recursive: true })}
              onCompactFolder={engineReady() ? (url: AutomergeUrl) => engine?.compactFolderIndexes(url) : undefined}
              indexingProgress={indexingProgress()}
              onClearFolderIndexes={(url: AutomergeUrl) => {
                engine?.clearFolderIndexes(url);
                setDebugStats(engine?.stats() ?? null);
              }}
              onRebuildFailedIndex={engineReady() ? (folderUrl: AutomergeUrl, indexerId: string) => {
                engine?.rebuildFailedIndex(folderUrl, indexerId);
                setDebugStats(engine?.stats() ?? null);
              } : undefined}
            />
          </nav>
        }
      >
        <div class="searchboard__results">
          <div class="searchboard__results-header">
            {searchResults().length} result
            {searchResults().length !== 1 ? "s" : ""}
          </div>
          <For each={searchResults()}>
            {(result) => {
              const described = () => engine?.describe(result.docUrl) ?? {};
              const title = () => (described().title as string) || result.docUrl.slice(0, 16) + "...";
              const type = () => described().type as string | undefined;
              const snippets = () => result.matches.filter((m) => m.field !== "type" && m.snippet).slice(0, 2);
              return (
                <div
                  class="searchboard__result-item"
                  onClick={() =>
                    open({ url: result.docUrl, type: type() })
                  }
                >
                  <div class="searchboard__result-name">
                    {title()}
                  </div>
                  <div class="searchboard__result-meta">
                    <Show when={type()}>
                      <span class="searchboard__result-type">
                        {type()}
                      </span>
                    </Show>
                    <span class="searchboard__result-score">
                      {result.score.toFixed(2)}
                    </span>
                  </div>
                  <Show when={snippets().length > 0}>
                    <div class="searchboard__result-matches">
                      <For each={snippets()}>
                        {(match) => (
                          <span class="searchboard__result-match">
                            {match.snippet}
                          </span>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </Show>

      <Show
        when={
          isSearchMode() && searchResults().length === 0 && searchQuery().trim()
        }
      >
        <div class="searchboard__no-results">
          No results found
        </div>
      </Show>
      </div>

      <Show when={moduleSettingsUrl() && contactUrl()}>
        <footer class="sideboard-footer">
          <button
            onClick={() => open({ url: moduleSettingsUrl()! })}
            class="sideboard-footer__button"
            title="Modules"
          >
            <PackageIcon />
            <span>Modules</span>
          </button>

          <button
            onClick={() =>
              open({
                url: accountDocUrl(),
                toolId: "account-picker",
              })
            }
            class="sideboard-footer__button sideboard-footer__avatar"
          >
            <patchwork-view doc-url={contactUrl()!} tool-id="contact-avatar" />
          </button>

          <button
            onClick={() =>
              open({
                url: accountDocUrl(),
                toolId: "frame-configurator",
              })
            }
            class="sideboard-footer__button"
            title="Settings"
          >
            <SettingsIcon />
            <span>Settings</span>
          </button>
        </footer>
      </Show>
    </aside>
  );
}
