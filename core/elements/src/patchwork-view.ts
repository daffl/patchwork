import {
  type AutomergeUrl,
  type DocHandle,
  type DocHandleChangePayload,
  type Repo,
} from "@automerge/automerge-repo";
import {
  getSuggestedImportUrl,
  getType,
  type HasPatchworkMetadata,
} from "@inkandswitch/patchwork-filesystem";
import {
  getFallbackTool,
  getRegistry,
  isLoadablePlugin,
  type LoadedTool,
} from "@inkandswitch/patchwork-plugins";

import {
  docIdFromAutomergeUrl,
  type initializeAutomergeRepoKeyhive,
} from "@automerge/automerge-repo-keyhive";

type AutomergeRepoKeyhive = Awaited<
  ReturnType<typeof initializeAutomergeRepoKeyhive>
>;

const State = {
  none: "none",
  initializing: "initializing",
  rendering: "rendering",
  unable: "unable",
  rendered: "rendered",
  fallback: "fallback",
  error: "error",
} as const;

type State = (typeof State)[keyof typeof State];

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

// Keep track of docs being retried to prevent multiple patchwork-view instances
// from retrying the same document
const retryingDocs = new Set<string>();

export function registerPatchworkViewElement(
  params: RegisterPatchworkViewElementParams
) {
  const name = params.name ?? "patchwork-view";

  const repo = params.repo;

  if (customElements.get(name)) {
    console.error(`[patchwork-view] can't redefine custom element "${name}". It already exists`);
    return;
  }

  const attrs = {
    docUrl: "doc-url",
    toolId: "tool-id",
  };

  customElements.define(
    name,
    class PatchworkViewElement extends HTMLElement {
      repo = repo;
      hive = params.hive;
      // attributes, if these change it's new game +
      #docUrl: AutomergeUrl | null = null;
      #toolId: string | null = null;
      #handle: DocHandle<HasPatchworkMetadata> | null = null;
      #tool: LoadedTool | null = null;
      #state: State = State.none;
      #keyhiveRetrySetup = false;
      #handlingKeyhiveSync = false;
      #pendingKeyhiveSync = false;

      get docUrl() {
        return this.#docUrl;
      }

      set docUrl(url: AutomergeUrl | null) {
        if (this.#docUrl === url) return;
        this.#docUrl = url;
        const attr = this.getAttribute(attrs.docUrl);
        if (attr == url) return;
        if (url) {
          this.setAttribute(attrs.docUrl, url);
        } else {
          this.removeAttribute(attrs.docUrl);
        }
      }

      get toolId() {
        return this.#toolId;
      }

      set toolId(id: string | null) {
        if (this.#toolId === id) return;
        this.#toolId = id;
        const attr = this.getAttribute(attrs.toolId);
        if (attr == id) return;
        if (id) {
          this.setAttribute(attrs.toolId, id);
        } else {
          this.removeAttribute(attrs.toolId);
        }
      }

      static get observedAttributes() {
        return [attrs.docUrl, attrs.toolId];
      }

      connectedCallback() {
        this.docUrl = this.getAttribute(attrs.docUrl) as AutomergeUrl;
        this.toolId = this.getAttribute(attrs.toolId);
        this.#init();
      }

      disconnectedCallback() {
        this.#teardown();
      }

      // When defined, this is called instead of connectedCallback() and disconnectedCallback()
      // each time the element is moved to a different place in the DOM via Element.moveBefore()
      connectedMoveCallback() {}

      attributeChangedCallback(name: string, _: string, val: string | null) {
        if (name === attrs.toolId) {
          if (this.toolId != val) {
            this.toolId = val;
            this.#teardown().then(() => this.#init());
          }
        }

        if (name === attrs.docUrl) {
          this.docUrl = val as AutomergeUrl;
          this.#teardown().then(() => this.#init());
        }
      }

      #onDocChange = (
        payload: DocHandleChangePayload<HasPatchworkMetadata>
      ) => {
        const { before, after } = payload.patchInfo;

        if (getSuggestedImportUrl(before) != getSuggestedImportUrl(after)) {
          this.#teardown().then(() => this.#init());
        }

        if (getType(before) != getType(after)) {
          this.#teardown().then(() => this.#init());
        }
      };

      #init = async () => {
        const toolRegistry = getRegistry("patchwork:tool");
        if (this.#state != State.none) {
          return;
        }

        if (!this.docUrl) {
          return;
        }

        this.#state = State.initializing;

        // Check keyhive access to determine read/write permissions
        // Access can be revoked, so we may have an outdated local copy
        let accessLevel: "None" | "Pull" | "Read" | "Write" | "Admin"  = "None";

        if (this.hive) {
          let keyhiveDocId;
          try {
            keyhiveDocId = docIdFromAutomergeUrl(this.docUrl);
          } catch {
            // Not a keyhive-protected document
            accessLevel = "Write";
          }

          if (keyhiveDocId) {
            const bestAccess = await this.hive.bestAccessForDoc(this.hive.active.individual.id, this.docUrl);
            accessLevel = bestAccess ? bestAccess.toString() : "None";
          }
        } else {
          // No keyhive protection
          accessLevel = "Write";
        }

        // TODO: Pass accessLevel to tool (e.g., so it can treat the doc as read-only)
        console.debug(`[patchwork-view] Access level for ${this.docUrl}: ${accessLevel}`);

        // Set up keyhive sync listener
        if (this.hive && !this.#keyhiveRetrySetup) {
          this.#keyhiveRetrySetup = true;
          const onKeyhiveSync = () => this.#handleKeyhiveSync();
          (this.hive.networkAdapter as any).on("ingest-remote", onKeyhiveSync);
          this.#teardowns.add(() => {
            (this.hive!.networkAdapter as any).off("ingest-remote", onKeyhiveSync);
          });
        }

        if (accessLevel === "None") {
          this.#state = State.unable;
          return;
        }

        try {
          this.#handle = await repo.find<HasPatchworkMetadata>(this.docUrl!);
        } catch (e) {
          if (e instanceof Error && e.message.includes("unavailable")) {
            this.#state = State.unable;
            return;
          }
          throw e;
        }

        // TODO: these are inlined and not separate functions
        // because we need to do some work getting types working well here.
        // @chee would be good to chat about this at some point.
        const removeAddedListener = toolRegistry.on(
          "registered",
          async (addedTool) => {
            const toolId = addedTool.id;
            const isChosenTool = toolId == this.toolId;
            if (this.#handle) {
              this.#fallbackId = getFallbackTool(this.#handle.doc())?.id;
            }
            const isFallbackTool = toolId == this.#fallbackId;

            if (isChosenTool || isFallbackTool) {
              if (isLoadablePlugin(addedTool)) {
                // if it's not loaded, load it now
                toolRegistry.load(addedTool.id);
              }
            }
          }
        );

        const removeLoadedListener = toolRegistry.on(
          "loaded",
          async (loadedTool) => {
            const toolId = loadedTool.id;
            const isChosenTool = toolId == this.toolId;
            const isFallbackTool = toolId == this.#fallbackId;

            if (isChosenTool || isFallbackTool) {
              if (this.#state == "unable") {
                this.#queueRender();
              }

              if (
                ((this.#state == "error" || this.#state == "rendered") &&
                  isChosenTool) ||
                (this.#state == "fallback" && isFallbackTool)
              ) {
                if (loadedTool.importUrl !== this.#tool?.importUrl) {
                  await this.#teardown();
                  this.#init();
                }
              }
            }
          }
        );

        this.#teardowns.add(() => {
          removeAddedListener();
          removeLoadedListener();
        });

        this.#handle.on("change", this.#onDocChange);
        this.#teardowns.add(() =>
          this.#handle!.off("change", this.#onDocChange)
        );

        this.#queueRender();
      };

      #teardowns = new Set<() => unknown | Promise<void>>();

      async #teardown() {
        if (this.#state == State.none) return;

        for (const fn of this.#teardowns) {
          await fn?.();
        }

        this.#teardowns.clear();
        this.#keyhiveRetrySetup = false;
        this.#handle = null;
        this.#tool = null;
        this.textContent = "";
        this.#state = State.none;
      }

      // TODO: We call repo.delete because the doc handle can get stuck
      // in unavailable state. This is an automerge-repo bug.
      async #clearDocCache() {
        if (!this.docUrl) return;

        // Prevent multiple instances from deleting simultaneously
        const alreadyClearing = retryingDocs.has(this.docUrl);
        if (!alreadyClearing) {
          retryingDocs.add(this.docUrl);
          try {
            const documentId = this.docUrl.replace("automerge:", "");
            const handle = (repo.handles as any)[documentId];
            if (handle && handle.state !== "deleted") {
              repo.delete(this.docUrl);
            }
          } catch {
            // Ignore delete errors
          }
        }

        await new Promise(resolve => setTimeout(resolve, 300));

        if (!alreadyClearing) {
          retryingDocs.delete(this.docUrl);
        }
      }

      // Handle keyhive sync events
      async #handleKeyhiveSync() {
        if (!this.docUrl || !this.hive) return;

        // If already handling, mark as pending so we check again after current completes
        if (this.#handlingKeyhiveSync) {
          this.#pendingKeyhiveSync = true;
          return;
        }
        this.#handlingKeyhiveSync = true;
        this.#pendingKeyhiveSync = false;

        try {
          // Check current access level
          let hasAccess = false;
          let accessCheckSucceeded = false;
          try {
            const keyhiveDocId = docIdFromAutomergeUrl(this.docUrl);
            if (keyhiveDocId) {
              const bestAccess = await this.hive.bestAccessForDoc(
                this.hive.active.individual.id,
                this.docUrl
              );
              // TODO: Check for more fine-grained access once we support more
              // fine-grained delegation (instead of just "Private" vs. "Public Write").
              // The doc should not be rendered if access is Pull and should be
              // read-only if it's Read.
              hasAccess = !!bestAccess;
              accessCheckSucceeded = true;
            } else {
              // Not keyhive-protected
              return;
            }
          } catch {
            // Not keyhive-protected or error
            return;
          }

          const isDisplayed = this.#state === State.rendered || this.#state === State.fallback;
          const isUnable = this.#state === State.unable;

          console.debug(`[patchwork-view] Keyhive sync for ${this.docUrl}: hasAccess=${hasAccess}, state=${this.#state}`);

          if (hasAccess && isUnable) {
            // Access was granted. Re-initialize.
            console.debug(`[patchwork-view] Access was granted for ${this.docUrl}. Re-initializing`);
            await this.#clearDocCache();
            this.#state = State.none;
            await this.#init();
          } else if (!hasAccess && isDisplayed && accessCheckSucceeded) {
            // Access was revoked.
            console.debug(`[patchwork-view] Access was revoked for ${this.docUrl}. Tearing down`);
            await this.#clearDocCache();
            await this.#teardown();
            await this.#init();
          }
        } finally {
          this.#handlingKeyhiveSync = false;
          if (this.#pendingKeyhiveSync) {
            this.#handleKeyhiveSync();
          }
        }
      }

      #queueRender() {
        if (this.#state == "none") return;
        if (this.#state == "rendering") return;
        this.#state = "rendering";
        queueMicrotask(() => this.#render());
      }

      #fallbackId: string | undefined;

      #render() {
        if (this.#state != "rendering") return;
        if (!this.docUrl || !this.#handle) {
          this.#state = "unable";
          return;
        }

        this.#fallbackId = getFallbackTool(this.#handle.doc())?.id;
        const fallingBack = !this.toolId;

        const toolId = this.toolId ?? this.#fallbackId;

        if (!toolId) {
          this.#state = "unable";
          console.warn(`no tool for ${this.#docUrl}`);
          this.#displayError(`I couldn't find a tool to open ${this.#docUrl}.`);
          return;
        }

        this.#tool =
          getRegistry<LoadedTool>("patchwork:tool").get(toolId) ?? null;

        if (!this.#tool) {
          this.#state = "unable";
          console.warn("Tool not found", toolId);
          this.#displayError(`I couldn't find the tool with id ${toolId}.`);
          return;
        }

        if (!this.#tool.module) {
          getRegistry("patchwork:tool").load(this.#tool.id);
          this.#state = "unable";
          console.warn("Tool not loaded", toolId);
          this.#displayError(`I couldn't load the tool with id ${toolId}.`);
          return;
        }

        try {
          const cleanup = this.#tool.module(this.#handle, this);
          if (typeof cleanup != "function") {
            console.warn(`return a cleanup function from ${toolId}`);
          }
          this.#teardowns.add(cleanup);
          this.#state = fallingBack ? "fallback" : "rendered";
        } catch (error) {
          this.append(
            Object.assign(document.createElement("div"), {
              innerHTML: /* html */ `
                <p>oh no!</p>
                <details>
                  <summary>${(error as Error).message ?? error}</summary>
                  <pre>${(error as Error).stack ?? ""}</pre>
              </details>
              `,
            })
          );
          console.error(error);

          this.#state = "error";
        }
      }

      #displayError = (error: string) => {
        this.style.display = "flex";
        this.style.alignItems = "center";
        this.style.justifyContent = "center";
        this.append(
          Object.assign(document.createElement("div"), {
            innerHTML: /* html */ `
              <p>Oh no! ${error}</p>
            `,
          })
        );
      };
    }
  );
}
