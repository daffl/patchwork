import "./index.css";
import { render } from "solid-js/web";
import { type ToolImplementation } from "@inkandswitch/patchwork-plugins";
import type { TinyPatchworkAccountDoc } from "./types.ts";
import "solid-devtools/setup";
import type { Indexer } from "./search/types.ts";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";

function addStyles(element: HTMLElement, textContent: string) {
  const id = "searchboard-styles";
  const el = element.querySelector(`#${id}`) ?? document.createElement("style");
  Object.assign(el, { textContent, id });
  element.append(el);
}

async function loadStyles() {
  const url = new URL("./index.css", import.meta.url);
  return (await fetch(url)).text();
}

export const plugins = [
  {
    id: "searchboard",
    type: "patchwork:tool" as const,
    tags: ["sidebar-account"],
    name: "Searchboard",
    supportedDatatypes: ["patchwork:account", "folder"],
    icon: "Search",
    unlisted: true,
    async load(): Promise<ToolImplementation<TinyPatchworkAccountDoc>> {
      const { Searchboard } = await import("./searchboard/searchboard.tsx");
      const css = await loadStyles();
      return (handle, element) => {
        addStyles(document.head, css);
        return render(
          () => (
            <Searchboard handle={handle} repo={element.repo} element={element} />
          ),
          element,
        );
      };
    },
  },
  {
    id: "graph-vis",
    type: "patchwork:tool" as const,
    tags: ["sidebar"],
    name: "Graph",
    supportedDatatypes: ["folder"],
    icon: "Network",
    async load(): Promise<ToolImplementation<FolderDoc>> {
      const { GraphVis } = await import("./graph-vis/graph-vis.tsx");
      return (handle, element) => {
        return render(
          () => <GraphVis handle={handle} element={element} />,
          element,
        );
      };
    },
  },
  {
    id: "type",
    type: "patchwork:index" as const,
    name: "Type",
    async load(): Promise<Indexer<any, any>> {
      const { typeIndexer } = await import("./indexers/type.ts");
      return typeIndexer;
    },
  },
  {
    id: "title",
    type: "patchwork:index" as const,
    name: "Title",
    async load(): Promise<Indexer<any, any>> {
      const { titleIndexer } = await import("./indexers/title.ts");
      return titleIndexer;
    },
  },
  {
    id: "fulltext",
    type: "patchwork:index" as const,
    name: "Fulltext",
    async load(): Promise<Indexer<any, any>> {
      const { fulltextIndexer } = await import("./indexers/fulltext.ts");
      return fulltextIndexer;
    },
  },
  {
    id: "graph",
    type: "patchwork:index" as const,
    name: "Graph (Links)",
    async load(): Promise<Indexer<any, any>> {
      const { graphIndexer } = await import("./indexers/graph.ts");
      return graphIndexer;
    },
  },
  {
    id: "nomic-embed-1.5",
    type: "patchwork:index" as const,
    name: "Vector Embeddings (nomic-embed-1.5)",
    async load(): Promise<Indexer<any, any>> {
      try {
        await import("@huggingface/transformers");
      } catch {
        console.warn(
          "[searchboard] @huggingface/transformers not available, vector indexer disabled"
        );
        throw new Error("@huggingface/transformers not available");
      }
      const { vectorIndexer } = await import("./indexers/vector.ts");
      return vectorIndexer;
    },
  },
];
