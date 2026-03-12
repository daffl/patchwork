import {
  type AutomergeUrl,
  type DocHandle,
  type Repo,
  type PeerId,
  type DocumentId,
  type NetworkAdapterInterface,
} from "@automerge/automerge-repo";
import {
  getFallbackTool,
  getRegistry,
  isLoadablePlugin,
  type LoadedTool,
} from "@inkandswitch/patchwork-plugins";
import {
  getType,
  type HasPatchworkMetadata,
} from "@inkandswitch/patchwork-filesystem";
import debug from "debug";
import { MountedEvent, NoToolEvent } from "./events.js";
import { createReframedContext, type ReframedContext } from "./reframed-lite.js";

const log = debug("patchwork:elements:box");

/**
 * A constructor that creates a MessageChannelNetworkAdapter from a MessagePort.
 * We accept this as a parameter to avoid adding a hard dependency on
 * @automerge/automerge-repo-network-messagechannel in this package.
 */
type MessageChannelNetworkAdapterConstructor = new (
  port: MessagePort
) => NetworkAdapterInterface;

/**
 * A constructor for creating a new Repo instance.
 * We accept this to avoid importing the concrete Repo class, since the
 * elements package only has the type.
 */
type RepoConstructor = new (config: {
  peerId?: PeerId;
  sharePolicy?: (
    peerId: PeerId,
    documentId?: DocumentId
  ) => Promise<boolean>;
}) => Repo;

export interface RegisterPatchworkBoxElementParams {
  name?: string;
  /** The parent repo with full access */
  repo: Repo;
  /** Repo constructor for creating gatekeeper and inner repos */
  RepoConstructor: RepoConstructor;
  /** MessageChannelNetworkAdapter constructor */
  MessageChannelNetworkAdapter: MessageChannelNetworkAdapterConstructor;
  /** Function to parse an AutomergeUrl into { documentId, heads } */
  parseAutomergeUrl: (url: AutomergeUrl) => { documentId: DocumentId };
}

export function registerPatchworkBoxElement(
  params: RegisterPatchworkBoxElementParams
) {
  const name = params.name ?? "patchwork-box";
  const parentRepo = params.repo;
  const {
    RepoConstructor: RepoCtor,
    MessageChannelNetworkAdapter: MCNAdapter,
    parseAutomergeUrl,
  } = params;

  if (customElements.get(name)) {
    console.error(`can't redefine a custom element. defining "${name}"`);
    return;
  }

  const attrs = {
    docUrl: "doc-url",
    toolId: "tool-id",
    allowed: "allowed",
  };

  customElements.define(
    name,
    class PatchworkBoxElement extends HTMLElement {
      #docUrl: AutomergeUrl | null = null;
      #toolId: string | null = null;
      #allowed: AutomergeUrl[] = [];
      #handle: DocHandle<HasPatchworkMetadata> | null = null;
      #tool: LoadedTool | null = null;
      #state: "none" | "initializing" | "rendering" | "unable" | "rendered" | "fallback" | "error" = "none";
      #requestedToolImports = new Set<string>();

      #shadowRoot: ShadowRoot;
      #reframedContext: ReframedContext | null = null;
      #gatekeeperRepo: Repo | null = null;
      #innerRepo: Repo | null = null;
      #teardowns = new Set<() => unknown | Promise<void>>();

      constructor() {
        super();
        this.#shadowRoot = this.attachShadow({ mode: "closed" });
      }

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

      get allowed() {
        return this.#allowed;
      }

      set allowed(urls: AutomergeUrl[]) {
        this.#allowed = urls;
        this.setAttribute(attrs.allowed, urls.join(","));
      }

      static get observedAttributes() {
        return [attrs.docUrl, attrs.toolId, attrs.allowed];
      }

      connectedCallback() {
        this.docUrl = this.getAttribute(attrs.docUrl) as AutomergeUrl;
        this.toolId = this.getAttribute(attrs.toolId);
        const allowedAttr = this.getAttribute(attrs.allowed);
        if (allowedAttr) {
          this.#allowed = allowedAttr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean) as AutomergeUrl[];
        }
        this.#init();
      }

      disconnectedCallback() {
        this.#teardown();
      }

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

        if (name === attrs.allowed) {
          this.#allowed = val
            ? (val
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean) as AutomergeUrl[])
            : [];
          this.#teardown().then(() => this.#init());
        }
      }

      #init = async () => {
        const toolRegistry = getRegistry("patchwork:tool");
        if (this.#state != "none") return;
        if (!this.docUrl) return;

        this.#state = "initializing";

        // Build the allowed set
        const allowedSet = new Set<DocumentId>();
        const docId = parseAutomergeUrl(this.docUrl).documentId;
        allowedSet.add(docId);
        for (const url of this.#allowed) {
          allowedSet.add(parseAutomergeUrl(url).documentId);
        }

        const sharePolicy = async (
          _peerId: PeerId,
          documentId?: DocumentId
        ) => {
          return !documentId || allowedSet.has(documentId);
        };

        // ── Repo sandwich ──

        // Gatekeeper repo: bridges parent repo with constrained access
        const { port1: toMain, port2: fromGatekeeper } = new MessageChannel();
        const { port1: toInner, port2: fromInner } = new MessageChannel();

        this.#gatekeeperRepo = new RepoCtor({
          peerId: `patchwork-box-gk-${crypto.randomUUID().slice(0, 8)}` as PeerId,
          sharePolicy,
        });

        // Connect gatekeeper ↔ parent repo
        parentRepo.networkSubsystem.addNetworkAdapter(new MCNAdapter(toMain));
        this.#gatekeeperRepo.networkSubsystem.addNetworkAdapter(
          new MCNAdapter(fromGatekeeper)
        );

        // Connect gatekeeper ↔ inner repo
        this.#gatekeeperRepo.networkSubsystem.addNetworkAdapter(
          new MCNAdapter(toInner)
        );

        // Inner repo: where the tool operates
        this.#innerRepo = new RepoCtor({
          peerId: `patchwork-box-in-${crypto.randomUUID().slice(0, 8)}` as PeerId,
          sharePolicy,
        });
        this.#innerRepo.networkSubsystem.addNetworkAdapter(
          new MCNAdapter(fromInner)
        );

        // ── Reframed context ──
        this.#reframedContext = createReframedContext(this.#shadowRoot);

        // ── Find doc through inner repo ──
        this.#handle = await this.#innerRepo.find<HasPatchworkMetadata>(this.docUrl);

        // ── Tool registry listeners ──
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

        this.#queueRender();
      };

      async #teardown() {
        if (this.#state == "none") return;

        for (const fn of this.#teardowns) {
          await fn?.();
        }
        this.#teardowns.clear();

        // Destroy reframed context (iframe + container)
        this.#reframedContext?.destroy();
        this.#reframedContext = null;

        // Clean up repos
        this.#gatekeeperRepo = null;
        this.#innerRepo = null;

        this.#handle = null;
        this.#tool = null;
        this.#requestedToolImports.clear();

        // Clear shadow root
        this.#shadowRoot.replaceChildren();

        this.#state = "none";
      }

      #queueRender() {
        if (this.#state == "none") return;
        if (this.#state == "rendering") return;
        this.#state = "rendering";
        queueMicrotask(() => this.#render());
      }

      #fallbackId: string | undefined;

      async #render() {
        if (this.#state != "rendering") return;
        if (!this.docUrl || !this.#handle || !this.#innerRepo) {
          this.#state = "unable";
          return;
        }

        // Wait for reframed context to be ready
        if (this.#reframedContext) {
          await this.#reframedContext.ready;
        }

        // Clear previous content in shadow root (except the reframed container)
        for (const child of Array.from(this.#shadowRoot.children)) {
          if (!child.hasAttribute("data-reframed-container")) {
            child.remove();
          }
        }

        const doc = this.#handle.doc();
        this.#fallbackId = getFallbackTool(doc)?.id;
        const fallingBack = !this.toolId;
        const toolId = this.toolId || this.#fallbackId;

        if (fallingBack) {
          log(`falling back to default tool for ${this.#docUrl}`);
        }

        if (!toolId) {
          this.#state = "unable";
          const hasPatchworkMetadata = doc && "@patchwork" in doc;
          if (!hasPatchworkMetadata) {
            log(`Document ${this.#docUrl} is missing @patchwork metadata`);
            this.#displayError(
              `This document is missing @patchwork metadata and cannot be opened.`
            );
          } else {
            log(`no tool for ${this.#docUrl}`);
            this.#displayError(
              `I couldn't find a tool to open ${this.#docUrl}.`
            );
          }
          return;
        }

        this.#tool =
          getRegistry<LoadedTool>("patchwork:tool").get(toolId) ?? null;

        if (fallingBack || !this.#tool) {
          this.#notool();
        }

        if (!this.#tool) {
          this.#state = "unable";
          this.#displayError(`I couldn't find the tool with id ${toolId}.`);
          return;
        }

        if (!this.#tool.module) {
          const toolRegistry = getRegistry("patchwork:tool");
          toolRegistry.load(this.#tool.id);
          if (toolRegistry.loading.has(this.#tool.id)) {
            this.#state = "unable";
            log(`loading ${toolId}`);
            this.#displayLoading(toolId);
          } else {
            this.#state = "unable";
            this.#displayError(
              `I couldn't load the tool with id ${toolId}.`
            );
          }
          return;
        }

        try {
          // Create host element inside the reframed container
          const hostContainer = this.#shadowRoot.querySelector(
            "[data-reframed-container]"
          );
          if (!hostContainer) {
            this.#state = "error";
            this.#displayError("Reframed container not found.");
            return;
          }

          const hostElement = document.createElement("div");
          hostElement.style.cssText = "width:100%;height:100%";
          hostContainer.appendChild(hostElement);

          // Attach inner repo to host element (tools access element.repo)
          (hostElement as any).repo = this.#innerRepo;

          // Execute tool render function
          // The tool's module runs in the parent JS context (pragmatic first step),
          // but DOM operations target the shadow root via the reframed container.
          const cleanup = this.#tool.module(this.#handle, hostElement as any);
          if (typeof cleanup != "function") {
            console.warn(`return a cleanup function from ${toolId}`);
          }
          this.#teardowns.add(cleanup);
          this.#state = fallingBack ? "fallback" : "rendered";
          this.dispatchEvent(
            new MountedEvent({ url: this.docUrl, toolId })
          );
        } catch (error) {
          const errorDiv = document.createElement("div");
          errorDiv.innerHTML = /* html */ `
            <p>oh no!</p>
            <details>
              <summary>${(error as Error).message ?? error}</summary>
              <pre style="white-space: pre-wrap;">${(error as Error).stack ?? ""}</pre>
            </details>
          `;
          this.#shadowRoot.appendChild(errorDiv);
          console.error(error);
          this.#state = "error";
        }
      }

      #displayLoading = (toolId: string) => {
        const div = document.createElement("div");
        div.style.display = "flex";
        div.style.alignItems = "center";
        div.style.justifyContent = "center";
        div.style.height = "100%";
        div.innerHTML = /* html */ `
          <style>
            @keyframes pw-box-loading-spin {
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
              animation: pw-box-loading-spin 0.8s linear infinite;
            "></div>
            <div style="font-size: 12px; color: #888;">loading ${toolId}</div>
          </div>
        `;
        this.#shadowRoot.appendChild(div);
      };

      #displayError = (error: string) => {
        const div = document.createElement("div");
        div.style.display = "flex";
        div.style.alignItems = "center";
        div.style.justifyContent = "center";
        div.style.transition = "opacity 2s linear 2s";
        div.style.opacity = "0";
        div.innerHTML = /* html */ `
          <details style="display: flex"><summary></summary><pre style="white-space: pre-wrap;"><code>${error}</code></pre></details>
        `;
        this.#shadowRoot.appendChild(div);
        setTimeout(() => {
          div.style.opacity = "1";
        });
      };

      #notool() {
        if (!this.docUrl || !this.#handle) return;
        const suggestedImportUrl =
          this.#handle.doc()?.["@patchwork"]?.suggestedImportUrl;
        if (
          !suggestedImportUrl ||
          this.#requestedToolImports.has(suggestedImportUrl)
        )
          return;
        this.#requestedToolImports.add(suggestedImportUrl);
        log("dispatching patchwork:no-tool for", this.docUrl);
        this.dispatchEvent(new NoToolEvent({ url: this.docUrl }));
      }
    }
  );
}
