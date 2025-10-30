import { createRoot } from "react-dom/client";
import type { ToolImplementation } from "@patchwork/plugins";
import { RepoContext } from "@automerge/automerge-repo-react-hooks";
import type { AutomergeUrl } from "@automerge/automerge-repo";

async function renderStyledTool(
  Component: React.FC<{ docUrl: AutomergeUrl }>,
  cssUrl: string
): Promise<ToolImplementation> {
  const styleText = await fetch(new URL(cssUrl, import.meta.url)).then((r) =>
    r.text()
  );

  return (handle, element) => {
    const shadowRoot = element.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(styleText);
    shadowRoot.adoptedStyleSheets = [sheet];

    const root = createRoot(shadowRoot);
    root.render(
      <RepoContext.Provider value={element.repo}>
        <Component docUrl={handle.url} />
      </RepoContext.Provider>
    );

    return () => root.unmount();
  };
}

export const plugins = [
  {
    type: "patchwork:tool",
    id: "orion/markwhen",
    name: "Markwhen",
    supportedDataTypes: ["markdown"],
    async load(): Promise<ToolImplementation> {
      const { MarkdownTool } = await import("./tool.tsx");
      return renderStyledTool(MarkdownTool, "./main.css");
    },
  },
];
