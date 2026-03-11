import {
  updateText,
  type AutomergeUrl,
  type Repo,
  type DocHandle,
} from "@automerge/automerge-repo";
import type { AutomergeRepoKeyhive } from "@automerge/automerge-repo-keyhive";
import { useDocument } from "@automerge/automerge-repo-solid-primitives";
import type {
  OpenDocumentEventDetail,
  PatchworkViewElement,
} from "@inkandswitch/patchwork-elements";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";
import { handleFilesDrop } from "./file-drop.ts";
import { createEffect, createSignal, onMount, Show, For } from "solid-js";
import CreateNew from "../create-new.tsx";
import { filter, filterMatches, setRenaming } from "../state.ts";
import { DocumentList } from "./document-list.tsx";
import Item from "./item.tsx";
import { ItemName } from "./name.tsx";
import { Chevron, BookIcon } from "../icons.tsx";
import type { FolderIndexStatus } from "../../search/engine.ts";
import { DropdownMenu } from "@kobalte/core/dropdown-menu";
import {
  dropTarget,
  throttledSetDropTarget,
  clearDropTarget,
  copyMode,
} from "../dnd/dnd.ts";
import { executeDrop } from "../dnd/operations.ts";
import { log } from "../dnd/debug.ts";

export default function Folder(props: {
  url: AutomergeUrl;
  repo: Repo;
  depth?: number;
  removeFromParent(): void;
  open(detail: OpenDocumentEventDetail): void;
  name?: string;
  hive?: AutomergeRepoKeyhive;
  selectedDocUrls: AutomergeUrl[];
  visitedFolders?: Set<AutomergeUrl>;
  element: PatchworkViewElement;
  rootFolderHandle: DocHandle<FolderDoc>;
  engineReady?: boolean;
  getFolderIndexStatus?: (url: AutomergeUrl) => FolderIndexStatus | undefined;
  onIndexFolder?: (url: AutomergeUrl) => void;
  onIndexFolderRecursive?: (url: AutomergeUrl) => void;
  onCompactFolder?: (url: AutomergeUrl) => void;
  indexingProgress?: { current: number; total: number } | null;
  onClearFolderIndexes?: (url: AutomergeUrl) => void;
  onRebuildFailedIndex?: (folderUrl: AutomergeUrl, indexerId: string) => void;
}) {
  const [ref, setRef] = createSignal<HTMLElement>();
  const [expanded, setExpanded] = createSignal(false);
  const [showIndexDetail, setShowIndexDetail] = createSignal(false);

  const [folder, handle] = useDocument<FolderDoc>(() => props.url, props);

  // Create a new Set with the current folder URL to prevent circular references
  const nextVisitedFolders = new Set(props.visitedFolders ?? []);
  nextVisitedFolders.add(props.url);

  const depth = () => props.depth ?? 1;
  const depthStyle = () => ({ "--depth": depth() + 1 });
  const folderDepthStyle = () => ({ "--depth": depth() });

  createEffect((last) => {
    if (!last && filter() && filterMatches(folder()!?.title ?? props.name)) {
      setExpanded(true);
    }
    return filter();
  });

  // lol @ this huge hack
  onMount(() => {
    setTimeout(() => {
      const has = !!ref()?.querySelector(
        ".document-list-item[aria-selected='true']"
      );
      setExpanded((open) => open || has);
    }, 500);
  });

  function rename(name: string) {
    handle()?.change((doc) => updateText(doc, ["title"], name));
  }

  async function handleDropIntoFolder(
    event: DragEvent,
    folderUrl: AutomergeUrl
  ) {
    log("Folder drop handler called for:", folderUrl);

    // Handle file drops from OS - add to beginning of folder
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      await handleFilesDrop(
        event.dataTransfer.files,
        handle()!,
        props.repo,
        "inside",
        0
      );
      return;
    }

    const dndData = event.dataTransfer?.getData("text/x-patchwork-dnd");
    if (!dndData) {
      log("No dnd data in drop event");
      return;
    }

    const { source, items } = JSON.parse(dndData);
    log("Drop data:", { source, items, folderUrl });

    executeDrop(
      {
        draggedIds: items.map((i: any) => i.id),
        draggedUrls: items.map((i: any) => i.url),
        targetId: folderUrl,
        position: "inside",
        sourceToolId: source,
        copyMode: copyMode(),
      },
      props.repo,
      props.rootFolderHandle,
      props.element.toolId!
    );
  }

  const folderDropState = () => {
    const target = dropTarget();
    if (!target || target.id !== props.url) return undefined;
    return target.position === "inside" ? "inside" : undefined;
  };

  return (
    <div
      class="document-list-folder"
      role="group"
      data-depth={depth()}
      style={folderDepthStyle()}
      aria-expanded={expanded()}
      data-dnd-container={props.url}
      data-drop-state={folderDropState()}
      ondragover={(event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();

        // Update drop effect based on copy mode
        const effect = copyMode() ? "copy" : "move";
        event.dataTransfer!.dropEffect = effect;

        // Only set "inside" if we're not directly over an item element
        // (If we're over an item, it will set its own above/below/inside position)
        const target = event.target as Element;
        const isOverItem = target.closest(".document-list-item");

        if (!isOverItem) {
          // Dropping into folder empty space
          throttledSetDropTarget({ id: props.url, position: "inside" });
        }
      }}
      ondragleave={(event: DragEvent) => {
        const related = event.relatedTarget as Element;
        if (!related || !(event.currentTarget as Element).contains(related)) {
          clearDropTarget();
        }
      }}
      ondrop={(event: DragEvent) => {
        log("Folder ondrop event fired", props.url);
        event.preventDefault();
        event.stopPropagation();

        // Check the drop position - only handle "inside" drops
        // (The item handles its own "above" and "below" drops)
        const target = dropTarget();

        if (target?.position === "inside") {
          handleDropIntoFolder(event, props.url);
        }
        clearDropTarget();
      }}
    >
      <Item
        aria-label={folder()?.title ?? props.name ?? ""}
        startRenaming={() => {
          setRenaming(props.url);
        }}
        remove={props.removeFromParent}
        id={props.url}
        url={props.url}
        name={folder()?.title ?? props.name ?? ""}
        pressed={props.selectedDocUrls.includes(props.url)}
        type="folder"
        element={props.element}
        repo={props.repo}
        rootFolderHandle={props.rootFolderHandle}
        isExpanded={expanded()}
        onToggleExpand={() => setExpanded((yn) => !yn)}
        openWith={(toolId) => {
          props.open({
            url: props.url,
            toolId,
            title: folder()?.title ?? props.name,
            type: "folder",
          });
        }}
      >
        <button
          aria-label={
            (expanded() ? "collapse" : "expand") +
            " " +
            (folder()?.title ?? props.name)
          }
          class="document-list-folder__toggle"
          onClick={(event) => {
            event.stopImmediatePropagation();
            setExpanded((yn) => !yn);
          }}
        >
          <Show when={expanded()} fallback={<Chevron />}>
            <Chevron style={{ rotate: "90deg" }} />
          </Show>
        </button>
        <ItemName
          name={folder()?.title ?? props.name}
          id={props.url}
          rename={rename}
        />
        <Show when={props.getFolderIndexStatus}>
          {(() => {
            const status = () => {
              void props.engineReady;
              return props.getFolderIndexStatus!(props.url);
            };
            const hasIndex = () => {
              const s = status();
              return s && (s.indexed || s.hasLegacyFormat);
            };
            const hasFailed = () => {
              const s = status();
              return s && s.failedIndexes && s.failedIndexes.length > 0;
            };
            const iconClass = () => {
              const s = status();
              if (!s || (!s.indexed && !s.hasLegacyFormat && !hasFailed()))
                return "folder-index-icon folder-index-icon--none";
              if (hasFailed())
                return "folder-index-icon folder-index-icon--error";
              if (s.hasLegacyFormat || s.missingEngineVersion)
                return "folder-index-icon folder-index-icon--stale";
              return "folder-index-icon folder-index-icon--active";
            };
            const progress = () => props.indexingProgress;
            return (
              <DropdownMenu
                open={showIndexDetail()}
                onOpenChange={setShowIndexDetail}
              >
                <DropdownMenu.Trigger
                  class={iconClass()}
                  title={hasIndex() ? "Index status" : "No index"}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                  }}
                  onMouseDown={(e: MouseEvent) => {
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                  }}
                >
                  <BookIcon />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content class="folder-index-dropdown">
                    <Show when={progress()}>
                      {(p) => (
                        <div class="folder-index-detail__progress">
                          Indexing {p().current}/{p().total}…
                        </div>
                      )}
                    </Show>
                    <Show when={hasFailed()}>
                      <div class="folder-index-detail__failed">
                        <For each={status()!.failedIndexes}>
                          {(fi) => (
                            <div class="folder-index-detail__failed-item">
                              <span class="folder-index-detail__failed-label">
                                {fi.indexerId}: {fi.error}
                              </span>
                              <Show when={props.onRebuildFailedIndex}>
                                <button
                                  class="folder-index-detail__failed-action"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    props.onRebuildFailedIndex!(props.url, fi.indexerId);
                                  }}
                                >
                                  Clear &amp; rebuild
                                </button>
                              </Show>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>
                    <Show
                      when={hasIndex()}
                      fallback={
                        <div class="folder-index-detail__actions">
                          <Show when={props.onIndexFolder}>
                            <DropdownMenu.Item
                              class="popmenu__item"
                              onSelect={() => props.onIndexFolder!(props.url)}
                              disabled={!!progress()}
                            >
                              Index folder
                            </DropdownMenu.Item>
                          </Show>
                          <Show when={props.onIndexFolderRecursive}>
                            <DropdownMenu.Item
                              class="popmenu__item"
                              onSelect={() => props.onIndexFolderRecursive!(props.url)}
                              disabled={!!progress()}
                            >
                              Index recursive
                            </DropdownMenu.Item>
                          </Show>
                        </div>
                      }
                    >
                      {(() => {
                        const s = () => status()!;
                        return (
                          <>
                            <Show when={s().hasLegacyFormat}>
                              <div class="folder-index-detail__warning">
                                Legacy format
                              </div>
                            </Show>
                            <Show when={s().missingEngineVersion}>
                              <div class="folder-index-detail__warning">
                                Missing engine version
                              </div>
                            </Show>
                            <Show when={s().indexerIds.length > 0}>
                              <div class="folder-index-detail__indexers">
                                <For each={s().indexerIds}>
                                  {(id) => <span class="folder-index-detail__tag">{id}</span>}
                                </For>
                              </div>
                            </Show>
                            <DropdownMenu.Item
                              class="popmenu__item"
                              onSelect={() => props.onIndexFolder?.(props.url)}
                              disabled={!!progress()}
                            >
                              Rebuild
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                              class="popmenu__item"
                              onSelect={() => props.onIndexFolderRecursive?.(props.url)}
                              disabled={!!progress()}
                            >
                              Rebuild recursive
                            </DropdownMenu.Item>
                            <Show when={props.onCompactFolder}>
                              <DropdownMenu.Item
                                class="popmenu__item"
                                onSelect={() => props.onCompactFolder!(props.url)}
                                disabled={!!progress()}
                              >
                                Compact
                              </DropdownMenu.Item>
                            </Show>
                            <DropdownMenu.Item
                              class="popmenu__item popmenu__item--danger"
                              onSelect={() => props.onClearFolderIndexes?.(props.url)}
                              disabled={!!progress()}
                            >
                              Remove index
                            </DropdownMenu.Item>
                          </>
                        );
                      })()}
                    </Show>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu>
            );
          })()}
        </Show>
        <CreateNew
          context={folder()?.title ?? props.name ?? ""}
          repo={props.repo}
          hive={props.hive}
          changeFolder={(fn) => handle()?.change(fn)}
          open={props.open}
        />
      </Item>

      <div
        ref={(el) => setRef(el)}
        class="document-list-folder__contents"
        classList={{ "document-list-folder__contents--hidden": !expanded() && !filter() }}
        data-depth={depth()}
        style={depthStyle()}
      >
        <DocumentList
          docs={folder()?.docs}
          repo={props.repo}
          depth={depth() + 1}
          handle={handle.latest!}
          open={props.open}
          hive={props.hive}
          selectedDocUrls={props.selectedDocUrls}
          visitedFolders={nextVisitedFolders}
          element={props.element}
          rootFolderHandle={props.rootFolderHandle}
          engineReady={props.engineReady}
          getFolderIndexStatus={props.getFolderIndexStatus}
          onIndexFolder={props.onIndexFolder}
          onIndexFolderRecursive={props.onIndexFolderRecursive}
          onCompactFolder={props.onCompactFolder}
          indexingProgress={props.indexingProgress}
          onClearFolderIndexes={props.onClearFolderIndexes}
          onRebuildFailedIndex={props.onRebuildFailedIndex}
        />
      </div>
    </div>
  );
}
