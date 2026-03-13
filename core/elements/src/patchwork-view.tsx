import {
  type AutomergeUrl,
  type DocHandle,
  type DocHandleChangePayload,
  type Repo,
} from "@automerge/automerge-repo";
import {
  getType,
  type HasPatchworkMetadata,
} from "@inkandswitch/patchwork-filesystem";
import {
  getFallbackTool,
  getRegistry,
  isLoadablePlugin,
  type LoadedTool,
} from "@inkandswitch/patchwork-plugins";
import debug from "debug";
import { MountedEvent, NoToolEvent } from "./events.js";
import { createSignal, createEffect, createMemo, onCleanup } from "solid-js";
import { customElement, noShadowDOM } from "solid-element";

const log = debug("patchwork:elements:view");

import type { initializeAutomergeRepoKeyhive } from "@automerge/automerge-repo-keyhive";

type AutomergeRepoKeyhive = Awaited<
  ReturnType<typeof initializeAutomergeRepoKeyhive>
>;

export interface RegisterPatchworkViewElementParams {
  name?: string;
  repo: Repo;
  hive?: AutomergeRepoKeyhive;
}

export interface PatchworkViewElement extends HTMLElement {
  repo: Repo;
  hive?: AutomergeRepoKeyhive;
  docUrl?: AutomergeUrl;
  toolId?: string;
}

function displayLoading(element: HTMLElement, toolId: string) {
  const div = document.createElement("div");
  div.style.display = "flex";
  div.style.alignItems = "center";
  div.style.justifyContent = "center";
  div.style.height = "100%";
  div.innerHTML = /* html */ `
    <style>
      @keyframes pw-loading-spin {
        to { transform: rotate(360deg); }
      }
    </style>
    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
      <div style="
        width: 24px;
        height: 24px;
        border: 3px solid #e0e0e0;
        border-top-color: #888;
        border-radius: 50%;
        animation: pw-loading-spin 0.8s linear infinite;
      "></div>
      <div style="font-size: 12px; color: #888;">loading ${toolId}</div>
    </div>
  `;
  element.append(div);
}

function displayError(element: HTMLElement, error: string) {
  const div = document.createElement("div");
  div.style.display = "flex";
  div.style.alignItems = "center";
  div.style.justifyContent = "center";
  div.style.transition = "opacity 2s linear 2s";
  div.style.opacity = "0";
  div.innerHTML = /* html */ `
    <details style="display: flex"><summary></summary><pre style="white-space: pre-wrap;"><code>${error}</code></pre></details>
  `;
  element.append(div);
  setTimeout(() => {
    div.style.opacity = "1";
  });
}

function resetDisplay(element: HTMLElement) {
  element.replaceChildren();
  element.style.display = "";
  element.style.alignItems = "";
  element.style.justifyContent = "";
}

export function registerPatchworkViewElement(
  params: RegisterPatchworkViewElementParams
) {
  const name = params.name ?? "patchwork-view";
  const repo = params.repo;

  if (customElements.get(name)) {
    console.error(`can't redefine a custom element. defining "${name}"`);
    return;
  }

  customElement(
    name,
    { docUrl: undefined as AutomergeUrl | undefined, toolId: undefined as string | undefined },
    (
      props: { docUrl?: AutomergeUrl; toolId?: string },
      { element }: { element: any }
    ) => {
      noShadowDOM();

      // Expose repo and hive on the element for consumers
      (element as any).repo = repo;
      (element as any).hive = params.hive;

      const toolRegistry = getRegistry<LoadedTool>("patchwork:tool");

      // 1. Resolve handle from docUrl
      const [handle, setHandle] = createSignal<DocHandle<HasPatchworkMetadata> | null>(null);
      createEffect(() => {
        const url = props.docUrl;
        if (!url) {
          setHandle(null);
          return;
        }
        // repo.find is sync but we Promise.resolve for compat
        Promise.resolve(repo.find<HasPatchworkMetadata>(url)).then((h) => {
          setHandle(() => h);
        });
        onCleanup(() => setHandle(null));
      });

      // 2. Bridge handle change events to a reactive doc signal
      const [doc, setDoc] = createSignal<HasPatchworkMetadata | null>(null, {
        equals: false,
      });
      // Version counter bumped on doc type change to force re-render
      const [typeVersion, setTypeVersion] = createSignal(0);

      createEffect(() => {
        const h = handle();
        if (!h) {
          setDoc(null);
          return;
        }
        setDoc(() => h.doc());

        const onChange = (
          payload: DocHandleChangePayload<HasPatchworkMetadata>
        ) => {
          setDoc(() => h.doc());
          const { before, after } = payload.patchInfo;
          if (getType(before) !== getType(after)) {
            setTypeVersion((v) => v + 1);
          }
        };
        h.on("change", onChange);
        onCleanup(() => h.off("change", onChange));
      });

      // 3. Derive fallback tool ID from doc
      const fallbackToolId = createMemo(() => {
        const d = doc();
        if (!d) return undefined;
        return getFallbackTool(d)?.id;
      });

      // 4. Effective tool ID (explicit prop takes priority)
      const effectiveToolId = createMemo(
        () => props.toolId || fallbackToolId()
      );

      // 5. Reactive tool from registry
      const [tool, setTool] = createSignal<LoadedTool | null>(null);
      createEffect(() => {
        const id = effectiveToolId();
        if (!id) {
          setTool(null);
          return;
        }
        setTool(() => (toolRegistry.get(id) as LoadedTool) ?? null);
        const off = toolRegistry.on("changed", () => {
          setTool(() => (toolRegistry.get(id) as LoadedTool) ?? null);
        });
        onCleanup(off);
      });

      // 6. NoToolEvent dispatch
      const requestedImports = new Set<string>();
      createEffect(() => {
        const url = props.docUrl;
        const d = doc();
        const h = handle();
        const t = tool();
        const fallingBack = !props.toolId;

        if (!url || !h || !d) return;

        if (fallingBack || !t) {
          const suggestedImportUrl =
            (d as any)?.["@patchwork"]?.suggestedImportUrl;
          if (
            suggestedImportUrl &&
            !requestedImports.has(suggestedImportUrl)
          ) {
            requestedImports.add(suggestedImportUrl);
            log("dispatching patchwork:no-tool for", url);
            element.dispatchEvent(new NoToolEvent({ url }));
          }
        }
      });

      // 7. Auto-load unloaded tools
      createEffect(() => {
        const t = tool();
        if (t && !t.module && isLoadablePlugin(t)) {
          toolRegistry.load(t.id);
        }
      });

      // 8. Main render effect
      createEffect(() => {
        const h = handle();
        const url = props.docUrl;
        const tid = effectiveToolId();
        const t = tool();
        typeVersion(); // track doc type changes

        resetDisplay(element);

        if (!url || !h) return;
        onCleanup(() => resetDisplay(element));

        const fallingBack = !props.toolId;

        if (fallingBack) {
          console.warn(`falling back to default tool for ${url}`);
        }

        if (!tid) {
          // Read doc non-reactively (via handle) to avoid re-triggering on every doc change
          const d = h.doc();
          const hasPatchworkMetadata = d && "@patchwork" in d;
          if (!hasPatchworkMetadata) {
            console.warn(
              `Document ${url} is missing @patchwork metadata`
            );
            displayError(
              element,
              `This document is missing @patchwork metadata and cannot be opened.`
            );
          } else {
            console.warn(`no tool for ${url}`);
            displayError(
              element,
              `I couldn't find a tool to open ${url}.`
            );
          }
          return;
        }

        if (!t) {
          displayError(
            element,
            `I couldn't find the tool with id ${tid}.`
          );
          return;
        }

        if (!t.module) {
          toolRegistry.load(t.id);
          if (toolRegistry.loading.has(t.id)) {
            log(`loading ${tid}`);
            displayLoading(element, tid);
          } else {
            displayError(
              element,
              `I couldn't load the tool with id ${tid}.`
            );
          }
          return;
        }

        try {
          const cleanup = t.module(h, element as any);
          if (typeof cleanup !== "function") {
            console.warn(`return a cleanup function from ${tid}`);
          }
          element.dispatchEvent(
            new MountedEvent({ url, toolId: tid })
          );
          onCleanup(() => cleanup?.());
        } catch (error) {
          element.append(
            Object.assign(document.createElement("div"), {
              innerHTML: /* html */ `
                <p>oh no!</p>
                <details>
                  <summary>${(error as Error).message ?? error}</summary>
                  <pre style="white-space: pre-wrap;">${(error as Error).stack ?? ""}</pre>
                </details>
              `,
            })
          );
          console.error(error);
        }
      });

      // Return nothing — tools do imperative DOM manipulation
      return undefined;
    }
  );
}
