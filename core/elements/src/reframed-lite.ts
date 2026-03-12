/**
 * reframed-lite: A lightweight iframe + shadow DOM isolation layer.
 *
 * Inspired by web-fragments' "reframed" approach, but purpose-built for
 * patchwork-box. Creates a hidden iframe for JS isolation and patches its
 * document/window APIs to operate on a shadow root instead.
 */

export interface ReframedContext {
  /** The hidden iframe providing JS isolation */
  iframe: HTMLIFrameElement;
  /** The iframe's window object (patched) */
  iframeWindow: Window & typeof globalThis;
  /** Resolves when the iframe is ready and patched */
  ready: Promise<void>;
  /** Tears down the iframe and all patches */
  destroy: () => void;
}

/**
 * Creates a reframed context: a hidden iframe whose document APIs are patched
 * to operate on the provided shadow root instead of the iframe's own document.
 *
 * This gives us JS isolation (code runs in the iframe's JS context) while
 * DOM rendering happens in the shadow root (visible to the user).
 */
export function createReframedContext(
  shadowRoot: ShadowRoot
): ReframedContext {
  const mainDocument = shadowRoot.host.ownerDocument;
  const mainWindow = mainDocument.defaultView!;

  // Create a container element inside the shadow root that acts as the
  // "document body" for the reframed context
  const container = mainDocument.createElement("div");
  container.setAttribute("data-reframed-container", "");
  container.style.cssText = "display:contents";
  shadowRoot.appendChild(container);

  // Create a hidden iframe for JS isolation
  const iframe = mainDocument.createElement("iframe");
  iframe.hidden = true;
  iframe.style.cssText = "display:none;position:absolute;width:0;height:0;border:none";
  iframe.srcdoc = "<!DOCTYPE html><html><head></head><body></body></html>";

  const { promise: ready, resolve: resolveReady } = Promise.withResolvers<void>();

  const abortController = new AbortController();

  iframe.addEventListener("load", () => {
    if (!iframe.contentWindow || !iframe.contentDocument) {
      console.error("reframed-lite: iframe loaded but contentWindow/contentDocument is null");
      return;
    }

    patchIframeContext(
      iframe,
      shadowRoot,
      container,
      mainWindow,
      mainDocument,
      abortController
    );
    resolveReady();
  });

  // Append to main document body (hidden)
  mainDocument.body.appendChild(iframe);

  return {
    iframe,
    get iframeWindow() {
      return iframe.contentWindow as Window & typeof globalThis;
    },
    ready,
    destroy() {
      abortController.abort();
      iframe.remove();
      container.remove();
    },
  };
}

function patchIframeContext(
  iframe: HTMLIFrameElement,
  shadowRoot: ShadowRoot,
  container: HTMLElement,
  mainWindow: Window & typeof globalThis,
  mainDocument: Document,
  abortController: AbortController
) {
  const iframeWindow = iframe.contentWindow as Window & typeof globalThis;
  const iframeDocument = iframe.contentDocument!;

  // ── Window patches ──

  // Observers need to operate on the main document's elements
  iframeWindow.IntersectionObserver = mainWindow.IntersectionObserver;
  iframeWindow.MutationObserver = mainWindow.MutationObserver;
  iframeWindow.ResizeObserver = mainWindow.ResizeObserver;

  // CSSStyleSheet must come from the main context to work with shadow DOM
  iframeWindow.CSSStyleSheet = mainWindow.CSSStyleSheet;

  // matchMedia needs the main window's viewport
  iframeWindow.matchMedia = mainWindow.matchMedia.bind(mainWindow);

  // navigator should reflect the main window's
  Object.defineProperty(iframeWindow, "navigator", {
    get: () => mainWindow.navigator,
    configurable: true,
    enumerable: true,
  });

  // Window size properties should reflect main window
  const sizeProps = [
    "innerHeight",
    "innerWidth",
    "outerHeight",
    "outerWidth",
    "visualViewport",
  ] as const;
  for (const prop of sizeProps) {
    Object.defineProperty(iframeWindow, prop, {
      get() {
        return mainWindow[prop];
      },
    });
  }

  // getComputedStyle needs to work on elements in the shadow root
  iframeWindow.getComputedStyle = function reframedGetComputedStyle(
    elt: Element,
    pseudoElt?: string | null
  ) {
    return mainWindow.getComputedStyle(elt, pseudoElt);
  };

  // requestAnimationFrame should use the main window's
  iframeWindow.requestAnimationFrame =
    mainWindow.requestAnimationFrame.bind(mainWindow);
  iframeWindow.cancelAnimationFrame =
    mainWindow.cancelAnimationFrame.bind(mainWindow);

  // ── instanceof patches ──
  // Extend global constructors so instanceof checks work across contexts
  const globalConstructors: Function[] = Object.entries(
    Object.getOwnPropertyDescriptors(iframeWindow)
  ).flatMap(([property, descriptor]) =>
    /^[A-Z]/.test(property) && typeof descriptor.value === "function"
      ? descriptor.value
      : []
  );

  function hasInstance(this: Function, instance: any) {
    const parentConstructor: Function =
      mainWindow[this.name as keyof typeof mainWindow];
    return (
      Function.prototype[Symbol.hasInstance].call(this, instance) ||
      (typeof parentConstructor === "function" &&
        instance instanceof parentConstructor)
    );
  }

  for (const ctor of globalConstructors) {
    try {
      Object.defineProperty(ctor, Symbol.hasInstance, { value: hasInstance });
    } catch {
      // Some constructors can't be patched (browser extensions, etc.)
    }
  }

  // ── Document patches ──

  Object.defineProperties(iframeDocument, {
    // Query methods → operate on container
    getElementById: {
      value(id: string) {
        return container.querySelector(`[id="${id}"]`);
      },
    },
    getElementsByClassName: {
      value(names: string) {
        return container.getElementsByClassName(names);
      },
    },
    getElementsByName: {
      value(name: string) {
        return container.querySelectorAll(`[name="${name}"]`);
      },
    },
    getElementsByTagName: {
      value(tagName: string) {
        return container.getElementsByTagName(tagName);
      },
    },
    getElementsByTagNameNS: {
      value(namespaceURI: string | null, name: string) {
        return container.getElementsByTagNameNS(namespaceURI, name);
      },
    },
    querySelector: {
      value(selector: string) {
        return container.querySelector(selector);
      },
    },
    querySelectorAll: {
      value(selector: string) {
        return container.querySelectorAll(selector);
      },
    },

    // Document structure → point to container
    documentElement: {
      get() {
        return container;
      },
    },
    head: {
      get() {
        return container;
      },
    },
    body: {
      get() {
        return container;
      },
    },

    // Active element
    activeElement: {
      get() {
        return (
          shadowRoot.activeElement ??
          (mainDocument.activeElement === mainDocument.body ? container : null)
        );
      },
    },

    // Style sheets → shadow root
    styleSheets: {
      get() {
        return shadowRoot.styleSheets;
      },
    },
    adoptedStyleSheets: {
      get() {
        return shadowRoot.adoptedStyleSheets;
      },
      set(value: CSSStyleSheet[]) {
        shadowRoot.adoptedStyleSheets = value;
      },
    },

    // Child-related properties
    childElementCount: {
      get() {
        return container.childElementCount;
      },
    },
    hasChildNodes: {
      value() {
        return container.hasChildNodes();
      },
    },
    children: {
      get() {
        return container.children;
      },
    },
    firstElementChild: {
      get() {
        return container.firstElementChild;
      },
    },
    firstChild: {
      get() {
        return container.firstChild;
      },
    },
    lastElementChild: {
      get() {
        return container.lastElementChild;
      },
    },
    lastChild: {
      get() {
        return container.lastChild;
      },
    },

    // dispatchEvent → container
    dispatchEvent: {
      value(event: Event) {
        return container.dispatchEvent(event);
      },
    },
  });

  // createElement: create in main document so elements work in the shadow root,
  // except for custom elements (contain '-') which might be defined in iframe context
  Object.defineProperties(iframeDocument, {
    createElement: {
      value: function createElement(
        ...args: Parameters<Document["createElement"]>
      ) {
        const [tagName] = args;
        return Document.prototype.createElement.apply(
          tagName.includes("-") ? iframeDocument : mainDocument,
          args as any
        );
      },
    },
    createElementNS: {
      value: function createElementNS(
        ...args: Parameters<Document["createElementNS"]>
      ) {
        const [namespaceURI, tagName] = args;
        return Document.prototype.createElementNS.apply(
          namespaceURI === "http://www.w3.org/1999/xhtml" &&
            tagName.includes("-")
            ? iframeDocument
            : mainDocument,
          args as any
        );
      },
    },
  });

  // Other document create methods → main document
  const createMethods = [
    "createComment",
    "createDocumentFragment",
    "createEvent",
    "createRange",
    "createTextNode",
    "createTreeWalker",
    "createNodeIterator",
  ] as const;

  for (const method of createMethods) {
    Object.defineProperty(iframeDocument, method, {
      value: function reframedCreate() {
        return (mainDocument[method] as Function).apply(
          mainDocument,
          arguments
        );
      },
    });
  }

  // ── Event listener patches ──
  // Events targeting iframe's window/document get retargeted to shadow root/container

  const iframeOnlyEvents = ["load", "popstate", "beforeunload", "unload"];

  const iframeTargetToReframedTarget = (target: EventTarget): EventTarget => {
    if (target === iframeWindow) return shadowRoot;
    if (target === iframeDocument) return container;
    return target;
  };

  const appToReframedListenerMap = new WeakMap<
    EventListener,
    EventListener
  >();

  const originalAddEventListener =
    iframeWindow.EventTarget.prototype.addEventListener;
  const originalRemoveEventListener =
    iframeWindow.EventTarget.prototype.removeEventListener;

  const reframedAddEventListener = new Proxy(originalAddEventListener, {
    apply(
      origAdd,
      originalTarget,
      args: Parameters<typeof originalAddEventListener>
    ) {
      const [eventName, listenerOrObj, options] = args;
      if (!listenerOrObj) return;

      if (!originalTarget) originalTarget = iframeWindow;

      // iframe-only events stay on the iframe window
      if (
        iframeOnlyEvents.includes(eventName) &&
        originalTarget === iframeWindow
      ) {
        origAdd.call(iframeWindow, eventName, listenerOrObj, options);
        return;
      }

      const appListener =
        typeof listenerOrObj === "object"
          ? listenerOrObj?.handleEvent
          : listenerOrObj;

      if (!appListener) {
        Reflect.apply(origAdd, originalTarget, args);
        return;
      }

      let reframedListener = appToReframedListenerMap.get(appListener);
      if (!reframedListener) {
        reframedListener = function reframedListener(event: Event) {
          appListener.call(originalTarget, event);
        };
        appToReframedListenerMap.set(appListener, reframedListener);
      }

      const reframedTarget = iframeTargetToReframedTarget(originalTarget);
      origAdd.call(reframedTarget, eventName, reframedListener, options);
    },
  });

  const reframedRemoveEventListener = new Proxy(originalRemoveEventListener, {
    apply(
      origRemove,
      originalTarget,
      args: Parameters<typeof originalRemoveEventListener>
    ) {
      const [eventName, listenerOrObj, options] = args;
      if (!listenerOrObj) return;

      if (!originalTarget) originalTarget = iframeWindow;

      if (
        iframeOnlyEvents.includes(eventName) &&
        originalTarget === iframeWindow
      ) {
        origRemove.call(iframeWindow, eventName, listenerOrObj, options);
        return;
      }

      const appListener =
        typeof listenerOrObj === "object"
          ? listenerOrObj?.handleEvent
          : listenerOrObj;

      if (!appListener) {
        Reflect.apply(origRemove, originalTarget, args);
        return;
      }

      const reframedListener = appToReframedListenerMap.get(appListener);
      if (!reframedListener) {
        Reflect.apply(origRemove, originalTarget, args);
        return;
      }

      const reframedTarget = iframeTargetToReframedTarget(originalTarget);
      origRemove.call(reframedTarget, eventName, reframedListener, options);
    },
  });

  iframeWindow.addEventListener = iframeDocument.addEventListener =
    reframedAddEventListener as typeof iframeWindow.addEventListener;
  iframeWindow.removeEventListener = iframeDocument.removeEventListener =
    reframedRemoveEventListener as typeof iframeWindow.removeEventListener;

  // Patch window.dispatchEvent to dispatch on shadow root for non-iframe events
  const origWindowDispatch = iframeWindow.dispatchEvent.bind(iframeWindow);
  iframeWindow.dispatchEvent = function reframedDispatchEvent(
    event: Event
  ): boolean {
    if (iframeOnlyEvents.includes(event?.type)) {
      return origWindowDispatch(event);
    }
    return shadowRoot.dispatchEvent(event);
  };
}
