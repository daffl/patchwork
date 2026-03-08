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
import { searchQuery, setSearchQuery, filter, setFilter } from "./state.ts";
import CreateNew from "./create-new.tsx";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";
import { createOpenEvent } from "./events.ts";
import { SearchIcon } from "./icons.tsx";
import { DocumentList } from "./document-list/document-list.tsx";
import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { OpenDocumentEventDetail } from "@inkandswitch/patchwork-elements";
import { useSubscribe } from "@inkandswitch/subscribables-solid";
import { $selectedDocUrls } from "@inkandswitch/annotations-selection";
import { createSignal, createEffect, Show, For, onCleanup } from "solid-js";
import { handleFilesDrop } from "./document-list/file-drop.ts";
import { createSearchEngine, type SearchEngine } from "../search/engine.ts";
import { parseQuery } from "../search/query-parser.ts";
import type { SearchResult } from "../search/types.ts";

export function Searchboard(
  props: PatchworkToolProps<TinyPatchworkAccountDoc | FolderDoc>,
) {
  const doc = makeDocumentProjection(props.handle);
  const [folder, folderHandle] = useDocument<FolderDoc>(
    () => ("rootFolderUrl" in doc ? doc.rootFolderUrl : props.handle.url),
    props,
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
  const [searchResults, setSearchResults] = createSignal<SearchResult[]>([]);
  const [indexingProgress, setIndexingProgress] = createSignal("");
  const [engineReady, setEngineReady] = createSignal(false);

  const isAccount = () => "rootFolderUrl" in doc;
  const isSearchMode = () => searchQuery().trim().length > 0;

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
    engine.init(rootUrl, props.repo).then(() => {
      setEngineReady(true);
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
      props.element.removeEventListener("patchwork:open-document", handler),
    );
  });

  async function handleIndexFolder(folderUrl?: AutomergeUrl) {
    if (!engine) return;
    const url =
      folderUrl ||
      ("rootFolderUrl" in doc
        ? (doc.rootFolderUrl as AutomergeUrl)
        : props.handle.url);
    setIndexingProgress("Indexing...");
    try {
      await engine.indexFolder(url, { recursive: true });
      setIndexingProgress("Done!");
      setTimeout(() => setIndexingProgress(""), 2000);
    } catch (e) {
      setIndexingProgress(`Error: ${e}`);
      setTimeout(() => setIndexingProgress(""), 5000);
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

  // look up doc info from folder tree for search results
  function findDocLink(
    url: AutomergeUrl,
  ): { name: string; type: string } | undefined {
    const f = folder();
    if (!f?.docs) return undefined;

    function searchInDocs(
      docs: { name: string; type: string; url: AutomergeUrl }[],
    ): { name: string; type: string } | undefined {
      for (const link of docs) {
        if (link.url === url) return { name: link.name, type: link.type };
      }
      return undefined;
    }

    return searchInDocs(f.docs);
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
      <div class="sideboard__filter-container sideboard-widget">
        <SearchIcon />
        <input
          name="search"
          class="sideboard__filter"
          placeholder="Search (type:markdown, &quot;exact&quot;)"
          value={searchQuery()}
          onInput={(event) => {
            setSearchQuery(event.target.value);
            setFilter(event.target.value.toLowerCase());
          }}
        />
      </div>

      <Show when={isAccount()}>
        <div class="searchboard__controls">
          <button
            class="searchboard__index-button"
            onClick={() => handleIndexFolder()}
            disabled={!!indexingProgress()}
          >
            {indexingProgress() || "Index Everything"}
          </button>
        </div>
      </Show>

      <Show
        when={isSearchMode() && searchResults().length > 0}
        fallback={
          <nav
            class="sideboard__doclist sideboard-widget"
            classList={{
              "sideboard__doclist--drag-over": isDraggingFile(),
            }}
            role="tree"
            aria-multiselectable="true"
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
                  insertIndex,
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
            />
          </nav>
        }
      >
        <div class="searchboard__results sideboard-widget">
          <div class="searchboard__results-header">
            {searchResults().length} result
            {searchResults().length !== 1 ? "s" : ""}
          </div>
          <For each={searchResults()}>
            {(result) => {
              const info = () => findDocLink(result.docUrl);
              return (
                <div
                  class="searchboard__result-item"
                  onClick={() =>
                    open({ url: result.docUrl, type: info()?.type })
                  }
                >
                  <div class="searchboard__result-name">
                    {info()?.name || result.docUrl.slice(0, 16) + "..."}
                  </div>
                  <div class="searchboard__result-meta">
                    <Show when={info()?.type}>
                      <span class="searchboard__result-type">
                        {info()?.type}
                      </span>
                    </Show>
                    <span class="searchboard__result-score">
                      {result.score.toFixed(2)}
                    </span>
                  </div>
                  <Show when={result.matches.length > 0}>
                    <div class="searchboard__result-matches">
                      <For each={result.matches.slice(0, 2)}>
                        {(match) => (
                          <span class="searchboard__result-match">
                            {match.snippet || match.field}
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

      <Show when={isSearchMode() && searchResults().length === 0 && searchQuery().trim()}>
        <div class="searchboard__no-results sideboard-widget">
          No results found
        </div>
      </Show>

      <Show when={moduleSettingsUrl() && contactUrl()}>
        <footer class="sideboard-footer">
          <button
            onClick={() => open({ url: moduleSettingsUrl()! })}
            class="sideboard-footer__button"
          >
            Modules
          </button>

          <button
            onClick={() =>
              open({
                url: accountDocUrl(),
                toolId: "account-picker",
              })
            }
            class="sideboard-footer__button"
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
          >
            Settings
          </button>
        </footer>
      </Show>
    </aside>
  );
}
