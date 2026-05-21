/**
 * <isolated-patchwork-view> — renders a patchwork tool inside a security-
 * isolated iframe on a separate origin.
 *
 * Same external interface as <patchwork-view> (attributes: doc-url, tool-id;
 * events: patchwork:mounted, patchwork:open-document) but the tool runs in
 * its own origin with its own service worker and IndexedDB.
 *
 * To avoid cyclic dependencies between patchwork-elements and
 * patchwork-bootloader, the bridge factory and RPC setup are injected via
 * the registration params rather than imported directly.
 */

import { type AutomergeUrl, type Repo } from "@automerge/automerge-repo";
import {
  getRegistry,
  getFallbackTool,
  type LoadedTool,
} from "@inkandswitch/patchwork-plugins";
import { type HasPatchworkMetadata } from "@inkandswitch/patchwork-filesystem";
import { MountedEvent, OpenDocumentEvent } from "./events.js";

/** Minimal interface for the filtered bridge (injected, not imported). */
export interface IsolatedBridge {
  iframePort: MessagePort;
  allow(docUrl: AutomergeUrl): void;
  destroy(): void;
}

export interface RegisterIsolatedPatchworkViewParams {
  /** Custom element name. Defaults to "isolated-patchwork-view". */
  name?: string;
  /** The host's Automerge repo. */
  repo: Repo;
  /** Maps a tool ID to the origin URL where its isolated site is served. */
  resolveToolOrigin: (toolId: string) => string;
  /** Factory to create a filtered repo bridge. Injected to avoid cyclic deps. */
  createBridge: (
    hostRepo: Repo,
    initialAllowed: AutomergeUrl[]
  ) => IsolatedBridge;
  /**
   * Factory to set up RPC between host and iframe. Injected to avoid cyclic deps.
   * Takes a MessagePort and event-dispatch callbacks, returns an object with a
   * `navigate(docUrl, toolId)` method for the host to call.
   */
  setupRpc: (
    port: MessagePort,
    callbacks: {
      onRequestDocument: (docUrl: string, reason: string) => Promise<boolean>;
      onOpenDocument: (
        url: string,
        toolId?: string,
        title?: string,
        type?: string
      ) => void;
      onMounted: (url: string, toolId: string) => void;
    }
  ) => { navigate(docUrl: string, toolId: string): void };
}

export function registerIsolatedPatchworkViewElement(
  params: RegisterIsolatedPatchworkViewParams
) {
  const elementName = params.name ?? "isolated-patchwork-view";
  const { repo, resolveToolOrigin, createBridge, setupRpc } = params;

  if (customElements.get(elementName)) {
    console.error(`can't redefine custom element "${elementName}"`);
    return;
  }

  const attrs = {
    docUrl: "doc-url",
    toolId: "tool-id",
  };

  customElements.define(
    elementName,
    class IsolatedPatchworkViewElement extends HTMLElement {
      #docUrl: AutomergeUrl | null = null;
      #toolId: string | null = null;
      #iframe: HTMLIFrameElement | null = null;
      #bridge: IsolatedBridge | null = null;
      #rpc: { navigate(docUrl: string, toolId: string): void } | null = null;
      #origin: string | null = null;
      #initEpoch = 0;
      #readyHandler: ((e: MessageEvent) => void) | null = null;

      get docUrl() {
        return this.#docUrl;
      }

      set docUrl(url: AutomergeUrl | null) {
        if (this.#docUrl === url) return;
        this.#docUrl = url;
        if (url) this.setAttribute(attrs.docUrl, url);
        else this.removeAttribute(attrs.docUrl);
      }

      get toolId() {
        return this.#toolId;
      }

      set toolId(id: string | null) {
        if (this.#toolId === id) return;
        this.#toolId = id;
        if (id) this.setAttribute(attrs.toolId, id);
        else this.removeAttribute(attrs.toolId);
      }

      static get observedAttributes() {
        return [attrs.docUrl, attrs.toolId];
      }

      connectedCallback() {
        if (!this.style.position) {
          this.style.position = "relative";
        }
        this.style.display = "block";

        this.#docUrl = this.getAttribute(attrs.docUrl) as AutomergeUrl;
        this.#toolId = this.getAttribute(attrs.toolId);
        this.#init();
      }

      disconnectedCallback() {
        this.#teardown();
      }

      attributeChangedCallback(
        name: string,
        old: string | null,
        val: string | null
      ) {
        if (old === val) return;

        if (name === attrs.toolId) {
          this.#toolId = val;
          // Tool changed → different origin, full re-init
          this.#teardown();
          this.#init();
        } else if (name === attrs.docUrl) {
          this.#docUrl = val as AutomergeUrl;
          if (this.#rpc && this.#toolId) {
            // Same tool, different doc → navigate via RPC
            this.#bridge?.allow(this.#docUrl!);
            this.#rpc.navigate(this.#docUrl!, this.#toolId);
          } else {
            this.#teardown();
            this.#init();
          }
        }
      }

      async #init() {
        if (!this.#docUrl) return;
        // Prevent re-entry if already initializing
        if (this.#iframe) return;

        const epoch = ++this.#initEpoch;
        let toolId = this.#toolId;
        const docUrl = this.#docUrl;

        // Fallback: resolve tool from document type if no tool-id specified
        if (!toolId) {
          const handle = await repo.find(docUrl);
          if (epoch !== this.#initEpoch) return;
          const doc = handle.doc() as HasPatchworkMetadata | undefined;
          if (doc) {
            toolId = getFallbackTool(doc)?.id ?? null;
          }
          if (!toolId) {
            console.warn(`[isolated-patchwork-view] no tool for ${docUrl}`);
            return;
          }
        }

        let origin: string;
        try {
          origin = resolveToolOrigin(toolId);
        } catch (err) {
          console.error(
            `[isolated-patchwork-view] failed to resolve origin for tool "${toolId}":`,
            err
          );
          return;
        }
        this.#origin = origin;

        // Create iframe
        const iframe = document.createElement("iframe");
        iframe.sandbox.add("allow-scripts", "allow-same-origin");
        iframe.src = `${origin}/isolated.html`;
        iframe.style.cssText =
          "position:absolute;inset:0;border:none;width:100%;height:100%;";
        this.appendChild(iframe);
        this.#iframe = iframe;

        // Wait for the isolated site to signal readiness
        await new Promise<void>((resolve) => {
          const handler = (e: MessageEvent) => {
            if (e.data?.type !== "isolated-patchwork-ready") return;
            if (e.source !== iframe.contentWindow) return;
            window.removeEventListener("message", handler);
            this.#readyHandler = null;
            resolve();
          };
          this.#readyHandler = handler;
          window.addEventListener("message", handler);
        });

        // Check for teardown race
        if (epoch !== this.#initEpoch) return;

        // Resolve which module to load in the iframe.
        // When tool-id is specified, use its importUrl from the registry.
        // Otherwise, determine the fallback tool from the document's datatype.
        let toolImportUrl: string | undefined;
        const registeredTool =
          getRegistry<LoadedTool>("patchwork:tool").get(toolId);
        if (registeredTool?.importUrl) {
          toolImportUrl = registeredTool.importUrl;
        } else {
          const handle = await repo.find<HasPatchworkMetadata>(docUrl);
          if (epoch !== this.#initEpoch) return;
          const fallback = getFallbackTool(handle.doc());
          toolImportUrl = fallback?.importUrl;
        }

        const initialAllowed: AutomergeUrl[] = [docUrl];

        // Create filtered bridge
        const bridge = createBridge(repo, initialAllowed);
        this.#bridge = bridge;

        // Create RPC channel
        const rpcChannel = new MessageChannel();

        // Set up RPC with injected factory
        this.#rpc = setupRpc(rpcChannel.port1, {
          onRequestDocument: async (requestedDocUrl, reason) => {
            console.warn(
              `[isolated-patchwork-view] tool "${toolId}" requests document access:`,
              requestedDocUrl,
              reason
            );
            bridge.allow(requestedDocUrl as AutomergeUrl);
            return true;
          },
          onOpenDocument: (url, openToolId, title, type) => {
            this.dispatchEvent(
              new OpenDocumentEvent({
                url: url as AutomergeUrl,
                toolId: openToolId,
                title,
                type,
              })
            );
          },
          onMounted: (url, mountedToolId) => {
            this.dispatchEvent(
              new MountedEvent({
                url: url as AutomergeUrl,
                toolId: mountedToolId,
              })
            );
          },
        });

        // Read the host page's importmap for the isolated iframe
        const importMapEl = document.querySelector('script[type="importmap"]');
        const importMap = importMapEl
          ? JSON.parse(importMapEl.textContent || "{}")
          : { imports: {} };

        // Create fetch proxy channel — the isolated SW sends fetch requests
        // on this port and the host performs the actual network fetch.
        const fetchProxyChannel = new MessageChannel();
        fetchProxyChannel.port1.onmessage = async (event) => {
          if (event.data.type !== "fetch-proxy-request") return;
          const { requestId, path } = event.data;
          try {
            const response = await fetch(path);
            const body = await response.arrayBuffer();
            const headers: [string, string][] = [];
            response.headers.forEach((value, key) => {
              headers.push([key, value]);
            });
            fetchProxyChannel.port1.postMessage(
              {
                type: "fetch-proxy-response",
                requestId,
                status: response.status,
                headers,
                body,
              },
              [body]
            );
          } catch (err) {
            fetchProxyChannel.port1.postMessage({
              type: "fetch-proxy-error",
              requestId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        };

        // Send init message with transferred ports
        iframe.contentWindow!.postMessage(
          {
            type: "isolated-patchwork-init",
            docUrl,
            toolId,
            toolImportUrl,
            importMap,
          },
          origin,
          [bridge.iframePort, rpcChannel.port2, fetchProxyChannel.port2]
        );
      }

      #teardown() {
        this.#initEpoch++;

        if (this.#readyHandler) {
          window.removeEventListener("message", this.#readyHandler);
          this.#readyHandler = null;
        }

        if (this.#bridge) {
          this.#bridge.destroy();
          this.#bridge = null;
        }

        this.#rpc = null;
        this.#origin = null;

        if (this.#iframe) {
          this.#iframe.remove();
          this.#iframe = null;
        }
      }
    }
  );
}
