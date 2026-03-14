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
import {
  createSignal,
  createEffect,
  createMemo,
  onCleanup,
  type JSX,
} from "solid-js";
import { Dynamic } from "solid-js/web";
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

// ── UI components ────────────────────────────────────────────────────────────

function Spin(props: { toolId: string }): JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        height: "100%",
      }}
    >
      <style>{`@keyframes pw-loading-spin { to { transform: rotate(360deg); } }`}</style>
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          "align-items": "center",
          gap: "8px",
        }}
      >
        <div
          style={{
            width: "24px",
            height: "24px",
            border: "3px solid #f0d0d0",
            "border-top-color": "#a69",
            "border-radius": "50%",
            animation: "pw-loading-spin 0.8s linear infinite",
          }}
        />
        <div style={{ "font-size": "14px", color: "#a69" }}>
          loading {props.toolId}
        </div>
      </div>
    </div>
  );
}

function SoftProblem(props: { message: string }): JSX.Element {
  let div!: HTMLDivElement;
  setTimeout(() => (div.style.opacity = "1"));
  return (
    <div
      ref={div}
      style={{
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        transition: "opacity 2s linear 2s",
        opacity: "0",
      }}
    >
      <details style={{ display: "flex" }}>
        <summary />
        <pre style={{ "white-space": "pre-wrap" }}>
          <code>{props.message}</code>
        </pre>
      </details>
    </div>
  );
}

function Crash(props: { error: Error }): JSX.Element {
  return (
    <div>
      <p>oh no!</p>
      <details>
        <summary>{props.error.message ?? String(props.error)}</summary>
        <pre style={{ "white-space": "pre-wrap" }}>
          {props.error.stack ?? ""}
        </pre>
      </details>
    </div>
  );
}

function PatchworkTool(props: {
  tool: LoadedTool;
  handle: DocHandle<HasPatchworkMetadata>;
  element: HTMLElement;
  url: AutomergeUrl;
  toolId: string;
}): JSX.Element {
  try {
    const cleanup = props.tool.module(props.handle, props.element as any);
    if (typeof cleanup !== "function") {
      console.warn(`return a cleanup function from ${props.toolId}`);
    }
    props.element.dispatchEvent(
      new MountedEvent({ url: props.url, toolId: props.toolId })
    );
    onCleanup(() => {
      cleanup?.();
      props.element.replaceChildren();
    });
  } catch (error) {
    console.error(error);
    return <Crash error={error as Error} />;
  }

  return undefined as unknown as JSX.Element;
}

// ── Registration ─────────────────────────────────────────────────────────────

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
    {
      docUrl: undefined as AutomergeUrl | undefined,
      toolId: undefined as string | undefined,
    },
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
      const [handle, setHandle] =
        createSignal<DocHandle<HasPatchworkMetadata> | null>(null);
      createEffect(() => {
        const url = props.docUrl;
        if (!url) {
          setHandle(null);
          return;
        }
        Promise.resolve(repo.find<HasPatchworkMetadata>(url)).then((h) => {
          setHandle(() => h);
        });
        onCleanup(() => setHandle(null));
      });

      // 2. Bridge handle change events to a reactive doc signal
      const [doc, setDoc] = createSignal<HasPatchworkMetadata | null>(null, {
        equals: false,
      });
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
          const suggestedImportUrl = (d as HasPatchworkMetadata)?.["@patchwork"]
            ?.suggestedImportUrl;
          if (suggestedImportUrl && !requestedImports.has(suggestedImportUrl)) {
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

      // 8. Derive view as a component
      const view = createMemo((): (() => JSX.Element) | undefined => {
        const h = handle();
        const url = props.docUrl;
        const tid = effectiveToolId();
        const t = tool();
        typeVersion();

        if (!url || !h) return undefined;

        const fallingBack = !props.toolId;
        if (fallingBack) {
          console.warn(`falling back to default tool for ${url}`);
        }

        if (!tid) {
          const d = h.doc();
          const hasPatchworkMetadata = d && "@patchwork" in d;
          if (!hasPatchworkMetadata) {
            console.warn(`Document ${url} is missing @patchwork metadata`);
            return () => (
              <SoftProblem message="This document is missing @patchwork metadata and cannot be opened." />
            );
          }
          console.warn(`no tool for ${url}`);
          return () => (
            <SoftProblem message={`I couldn't find a tool to open ${url}.`} />
          );
        }

        if (!t) {
          return () => (
            <SoftProblem message={`I couldn't find the tool with id ${tid}.`} />
          );
        }

        if (!t.module) {
          toolRegistry.load(t.id);
          if (toolRegistry.loading.has(t.id)) {
            log(`loading ${tid}`);
            return () => <Spin toolId={tid} />;
          }
          return () => (
            <SoftProblem message={`I couldn't load the tool with id ${tid}.`} />
          );
        }

        return () => (
          <PatchworkTool
            tool={t}
            handle={h}
            element={element}
            url={url}
            toolId={tid}
          />
        );
      });

      return <Dynamic component={view()} />;
    }
  );
}
