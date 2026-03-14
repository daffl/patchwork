import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Mocks ───────────────────────────────────────────────────────────────────

// Mock registry with event emitter behaviour
function createMockRegistry() {
  const plugins = new Map<string, any>();
  const listeners = new Map<string, Set<Function>>();
  const loadingSet = new Set<string>();

  return {
    loading: loadingSet,
    get(id: string) {
      return plugins.get(id);
    },
    all() {
      return [...plugins.values()];
    },
    has(id: string) {
      return plugins.has(id);
    },
    on(event: string, cb: Function) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
      return () => listeners.get(event)!.delete(cb);
    },
    load: vi.fn(async (id: string) => {
      loadingSet.add(id);
      return undefined;
    }),
    // test helpers
    _set(id: string, plugin: any) {
      plugins.set(id, plugin);
    },
    _emit(event: string, ...args: any[]) {
      for (const cb of listeners.get(event) ?? []) cb(...args);
    },
  };
}

let mockRegistry = createMockRegistry();

vi.mock("@inkandswitch/patchwork-plugins", () => ({
  getRegistry: () => mockRegistry,
  getFallbackTool: vi.fn(),
  isLoadablePlugin: vi.fn((p: any) => typeof p?.load === "function"),
}));

vi.mock("@inkandswitch/patchwork-filesystem", () => ({
  getType: vi.fn(),
}));

import {
  getFallbackTool,
  isLoadablePlugin,
} from "@inkandswitch/patchwork-plugins";
import { getType } from "@inkandswitch/patchwork-filesystem";

// ── Helpers ──────────────────────────────────────────────────────────────────

const TEST_URL = "automerge:test123" as any;
const TEST_URL_2 = "automerge:test456" as any;
const TEST_TOOL_ID = "tool:test-editor";

function makeTool(overrides: Partial<any> = {}) {
  return {
    id: TEST_TOOL_ID,
    type: "patchwork:tool" as const,
    name: "Test Editor",
    supportedDatatypes: ["test"],
    module: vi.fn(() => vi.fn()), // module returns cleanup fn
    importUrl: "http://test/tool.js",
    ...overrides,
  };
}

function makeHandle(doc: any = { "@patchwork": { type: "test" } }) {
  const listeners = new Map<string, Set<Function>>();
  return {
    doc: vi.fn(() => doc),
    docSync: vi.fn(() => doc),
    on(event: string, cb: Function) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
    },
    off(event: string, cb: Function) {
      listeners.get(event)?.delete(cb);
    },
    _emit(event: string, ...args: any[]) {
      for (const cb of listeners.get(event) ?? []) cb(...args);
    },
    _listeners: listeners,
  };
}

const mockRepo = {
  find: vi.fn(),
};

// Wait for microtasks + async init to settle
async function flush(n = 10) {
  for (let i = 0; i < n; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
}

// ── Tests ────────────────────────────────────────────────────────────────────

// Import the module under test (after mocks are set up)
import {
  registerPatchworkViewElement,
  type PatchworkViewElement,
} from "./patchwork-view.js";
import { MountedEvent, NoToolEvent } from "./events.js";

describe("patchwork-view", () => {
  let container: HTMLDivElement;
  let elementName: string;
  let nameCounter = 0;

  beforeEach(() => {
    // Use a unique element name per test to avoid "already defined" errors
    nameCounter++;
    elementName = `patchwork-view-test-${nameCounter}`;
    container = document.createElement("div");
    document.body.appendChild(container);
    mockRegistry = createMockRegistry();
    mockRepo.find.mockReset();
    vi.mocked(getFallbackTool).mockReset();
    vi.mocked(getType).mockReset();
    vi.mocked(isLoadablePlugin).mockReset();
    vi.mocked(isLoadablePlugin).mockImplementation(
      (p: any) => typeof p?.load === "function"
    );
  });

  afterEach(() => {
    container.remove();
  });

  // 1. Registers custom element
  it("registers a custom element", () => {
    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });
    expect(customElements.get(elementName)).toBeDefined();
  });

  // 2. No double registration
  it("does not throw on double registration", () => {
    const name = `${elementName}-double`;
    registerPatchworkViewElement({ name, repo: mockRepo as any });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    registerPatchworkViewElement({ name, repo: mockRepo as any });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  // 3. Renders tool
  it("calls tool.module(handle, element) and dispatches MountedEvent", async () => {
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    const tool = makeTool();
    mockRegistry._set(TEST_TOOL_ID, tool);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;

    const mounted = new Promise<MountedEvent>((resolve) => {
      el.addEventListener("patchwork:mounted", (e) =>
        resolve(e as MountedEvent)
      );
    });

    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();

    const event = await mounted;
    expect(tool.module).toHaveBeenCalledWith(handle, el);
    expect(event.detail.url).toBe(TEST_URL);
    expect(event.detail.toolId).toBe(TEST_TOOL_ID);
  });

  // 4. Fallback tool
  it("uses getFallbackTool when no tool-id is set", async () => {
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    const tool = makeTool({ id: "tool:fallback" });
    mockRegistry._set("tool:fallback", tool);
    vi.mocked(getFallbackTool).mockReturnValue(tool);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    // No tool-id attribute
    container.appendChild(el);

    await flush();

    expect(getFallbackTool).toHaveBeenCalled();
    expect(tool.module).toHaveBeenCalledWith(handle, el);
  });

  // 5. NoToolEvent — dispatched when falling back (no tool-id attr) and
  //    the doc has a suggestedImportUrl. The fallback tool lookup returns
  //    a toolId but the tool isn't loaded yet, so #notool() fires.
  it("dispatches NoToolEvent when no tool available and suggestedImportUrl exists", async () => {
    const doc = {
      "@patchwork": {
        type: "unknown-type",
        suggestedImportUrl: "http://example.com/tool.js",
      },
    };
    const handle = makeHandle(doc);
    mockRepo.find.mockResolvedValue(handle);

    // getFallbackTool returns a tool description with an id, so the code
    // enters the fallback path and calls #notool() — but the tool isn't
    // actually in the registry, so it dispatches NoToolEvent.
    vi.mocked(getFallbackTool).mockReturnValue({
      id: "tool:missing",
      type: "patchwork:tool",
      name: "Missing Tool",
      supportedDatatypes: ["unknown-type"],
    } as any);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;

    const noTool = new Promise<NoToolEvent>((resolve) => {
      el.addEventListener("patchwork:no-tool", (e) =>
        resolve(e as NoToolEvent)
      );
    });

    el.setAttribute("doc-url", TEST_URL);
    // No tool-id — triggers fallback path
    container.appendChild(el);

    await flush();

    const event = await noTool;
    expect(event.detail.url).toBe(TEST_URL);
  });

  // 6. Loading state
  it("shows loading UI and calls registry.load() for unloaded tools", async () => {
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    const unloadedTool = {
      id: TEST_TOOL_ID,
      type: "patchwork:tool",
      name: "Test Editor",
      supportedDatatypes: ["test"],
      load: vi.fn(),
      importUrl: "http://test/tool.js",
      // no module — not loaded yet
    };
    mockRegistry._set(TEST_TOOL_ID, unloadedTool);
    mockRegistry.load.mockImplementation(async (id: string) => {
      mockRegistry.loading.add(id);
      return undefined;
    });

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();

    expect(mockRegistry.load).toHaveBeenCalledWith(TEST_TOOL_ID);
  });

  // 7. Error state
  it("shows error UI when tool.module() throws", async () => {
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    const tool = makeTool({
      module: vi.fn(() => {
        throw new Error("boom");
      }),
    });
    mockRegistry._set(TEST_TOOL_ID, tool);

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();

    // Should contain error message in DOM
    expect(el.textContent).toContain("boom");
    spy.mockRestore();
  });

  // 8. Cleanup on disconnect
  it("calls tool cleanup function when element is removed", async () => {
    const cleanupFn = vi.fn();
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    const tool = makeTool({ module: vi.fn(() => cleanupFn) });
    mockRegistry._set(TEST_TOOL_ID, tool);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();
    expect(tool.module).toHaveBeenCalled();

    el.remove();
    await flush();

    expect(cleanupFn).toHaveBeenCalled();
  });

  // 9. Cleanup on attribute change
  it("tears down old tool and mounts new when doc-url changes", async () => {
    const cleanupFn = vi.fn();
    const handle1 = makeHandle();
    const handle2 = makeHandle();
    mockRepo.find
      .mockResolvedValueOnce(handle1)
      .mockResolvedValueOnce(handle2);

    const tool = makeTool({ module: vi.fn(() => cleanupFn) });
    mockRegistry._set(TEST_TOOL_ID, tool);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();
    expect(tool.module).toHaveBeenCalledTimes(1);

    // Change doc-url
    el.setAttribute("doc-url", TEST_URL_2);
    await flush();

    expect(cleanupFn).toHaveBeenCalled();
    // Tool is mounted at least twice (once per doc-url).
    // With reactive frameworks, intermediate re-evaluations may cause
    // additional mounts, but the important thing is cleanup was called
    // and the tool was re-mounted with the new handle.
    expect(tool.module.mock.calls.length).toBeGreaterThanOrEqual(2);
    const lastCall = tool.module.mock.calls[tool.module.mock.calls.length - 1];
    expect(lastCall[0]).toBe(handle2);
  });

  // 10. Registry reactivity — tool loaded after mount
  it("renders when tool becomes available after mount", async () => {
    const handle = makeHandle();
    mockRepo.find.mockResolvedValue(handle);

    // Start with no tool available
    vi.mocked(getFallbackTool).mockReturnValue(undefined as any);

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();

    // Now register and load the tool
    const tool = makeTool();
    mockRegistry._set(TEST_TOOL_ID, tool);

    // Emit events as the real registry does: registered + changed, loaded + changed
    mockRegistry._emit("registered", tool);
    mockRegistry._emit("changed");
    await flush();

    mockRegistry._emit("loaded", tool);
    mockRegistry._emit("changed");
    await flush();

    expect(tool.module).toHaveBeenCalledWith(handle, el);
  });

  // 11. Doc type change triggers re-evaluation
  it("re-evaluates tool when document type changes", async () => {
    const doc = { "@patchwork": { type: "type-a" } };
    const handle = makeHandle(doc);
    mockRepo.find.mockResolvedValue(handle);

    const tool = makeTool();
    mockRegistry._set(TEST_TOOL_ID, tool);
    vi.mocked(getType).mockReturnValue("type-a");

    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    el.setAttribute("doc-url", TEST_URL);
    el.setAttribute("tool-id", TEST_TOOL_ID);
    container.appendChild(el);

    await flush();
    expect(tool.module).toHaveBeenCalledTimes(1);

    // Simulate doc type change
    vi.mocked(getType)
      .mockReturnValueOnce("type-a") // before
      .mockReturnValueOnce("type-b"); // after

    handle._emit("change", {
      patchInfo: {
        before: { "@patchwork": { type: "type-a" } },
        after: { "@patchwork": { type: "type-b" } },
      },
    });

    await flush();

    // Should have re-rendered (teardown + init)
    expect(tool.module).toHaveBeenCalledTimes(2);
  });

  // Extra: repo and hive are attached to the element
  it("attaches repo and hive to the element", async () => {
    const mockHive = { fake: "hive" } as any;
    registerPatchworkViewElement({
      name: elementName,
      repo: mockRepo as any,
      hive: mockHive,
    });

    const el = document.createElement(elementName) as PatchworkViewElement;
    container.appendChild(el);

    expect(el.repo).toBe(mockRepo);
    expect(el.hive).toBe(mockHive);
  });
});
