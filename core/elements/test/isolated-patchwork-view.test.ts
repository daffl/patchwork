import {
  registerIsolatedPatchworkViewElement,
  type IsolatedBridge,
} from "../src/isolated-patchwork-view.js";

class FakeHTMLElement extends EventTarget {
  style: Record<string, string> = {};
  children: any[] = [];
  #attributes = new Map<string, string>();

  getAttribute(name: string) {
    return this.#attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string) {
    const oldValue = this.getAttribute(name);
    this.#attributes.set(name, value);
    (this as any).attributeChangedCallback?.(name, oldValue, value);
  }

  removeAttribute(name: string) {
    const oldValue = this.getAttribute(name);
    this.#attributes.delete(name);
    (this as any).attributeChangedCallback?.(name, oldValue, null);
  }

  appendChild(child: any) {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  removeChild(child: any) {
    this.children = this.children.filter((candidate) => candidate !== child);
  }

  seedAttribute(name: string, value: string) {
    this.#attributes.set(name, value);
  }
}

class FakeIFrameElement {
  sandbox = { add: vi.fn() };
  style = { cssText: "" };
  src = "";
  parentNode: FakeHTMLElement | null = null;
  contentWindow = {};

  remove() {
    this.parentNode?.removeChild(this);
    this.parentNode = null;
  }
}

describe("<isolated-patchwork-view>", () => {
  const registry = new Map<string, CustomElementConstructor>();

  beforeEach(() => {
    registry.clear();
    vi.stubGlobal("HTMLElement", FakeHTMLElement);
    vi.stubGlobal("customElements", {
      get: (name: string) => registry.get(name),
      define: (name: string, ctor: CustomElementConstructor) => {
        registry.set(name, ctor);
      },
    });
    vi.stubGlobal("window", {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("document", {
      createElement: vi.fn((tag: string) => {
        if (tag === "iframe") return new FakeIFrameElement();
        throw new Error(`unexpected tag ${tag}`);
      }),
      querySelector: vi.fn(() => ({ textContent: '{"imports":{}}' })),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads shuttle.html in the isolated iframe", () => {
    const bridge: IsolatedBridge = {
      iframePort: new MessageChannel().port1,
      allow: vi.fn(),
      destroy: vi.fn(),
    };

    registerIsolatedPatchworkViewElement({
      name: "test-isolated-patchwork-view",
      repo: { find: vi.fn() } as any,
      resolveToolOrigin: () => "https://isolated-raw.patchwork.example.com",
      createBridge: () => bridge,
      setupRpc: () => ({ navigate: vi.fn() }),
    });

    const ElementCtor = registry.get("test-isolated-patchwork-view")!;
    const element = new ElementCtor() as any;
    element.seedAttribute("doc-url", "automerge:test-doc");
    element.seedAttribute("tool-id", "raw");

    element.connectedCallback();

    const iframe = element.children[0] as FakeIFrameElement;
    expect(iframe.src).toBe(
      "https://isolated-raw.patchwork.example.com/shuttle.html"
    );
  });
});
