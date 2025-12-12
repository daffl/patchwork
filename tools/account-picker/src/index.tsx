import type { ToolImplementation } from "@inkandswitch/patchwork-plugins";
import { createRoot } from "react-dom/client";
import "./index.css";

function addStyles(
  textContent: string,
  element: HTMLElement = self.document?.head
) {
  const id = "account-styles";
  const el = element.querySelector(`#${id}`) ?? document.createElement("style");
  Object.assign(el, { textContent, id });
  element.append(el);
}

let styles: string;
async function loadStyles() {
  if (styles) return styles;
  const url = new URL("./index.css", import.meta.url);
  styles = await (await fetch(url)).text();
  return styles;
}

export const plugins = [
  {
    type: "patchwork:tool",
    id: "account-picker",
    name: "Account Picker",
    supportedDatatypes: ["account"],
    async load(): Promise<ToolImplementation> {
      const { RepoContext } =
        await import("@automerge/automerge-repo-react-hooks");
      const { AccountPicker } = await import("./AccountPicker");
      const style = await loadStyles();
      return (handle, element) => {
        const root = createRoot(element);
        addStyles(style, element.ownerDocument?.head);
        root.render(
          <RepoContext.Provider value={element.repo}>
            <AccountPicker handle={handle} element={element} />
          </RepoContext.Provider>
        );
        return () => root.unmount();
      };
    },
  },
];
