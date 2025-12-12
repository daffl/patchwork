import type { ToolImplementation } from "@inkandswitch/patchwork-plugins";
import "./index.css";
import { createRoot } from "react-dom/client";

function addStyles(
  textContent: string,
  element: HTMLElement = self.document?.head
) {
  const id = "contact-styles";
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
    type: "patchwork:datatype",
    id: "contact",
    name: "Contact",
    icon: "User",
    async load() {
      const { ContactDatatype } = await import("./datatype");
      return ContactDatatype;
    },
  },
  {
    type: "patchwork:tool",
    id: "contact",
    name: "Contact Viewer",
    supportedDatatypes: ["contact"],
    async load(): Promise<ToolImplementation> {
      const { RepoContext } =
        await import("@automerge/automerge-repo-react-hooks");
      const { ContactViewer } = await import("./components/ContactViewer");
      const styles = await loadStyles();
      return (handle, element) => {
        const root = createRoot(element);
        addStyles(styles, element.ownerDocument?.head);
        root.render(
          <RepoContext.Provider value={element.repo}>
            <ContactViewer docUrl={handle.url} />
          </RepoContext.Provider>
        );
        return () => root.unmount();
      };
    },
  },
  {
    type: "patchwork:tool",
    id: "contact-avatar",
    name: "Contact Avatar",
    supportedDatatypes: ["contact"],
    async load(): Promise<ToolImplementation> {
      const { RepoContext } =
        await import("@automerge/automerge-repo-react-hooks");
      const { ContactAvatar } = await import("./components/ContactAvatar");
      const styles = await loadStyles();
      return (handle, element) => {
        const root = createRoot(element);
        addStyles(styles, element.ownerDocument?.head);
        root.render(
          <RepoContext.Provider value={element.repo}>
            <ContactAvatar docUrl={handle.url} />
          </RepoContext.Provider>
        );
        return () => root.unmount();
      };
    },
  },
  {
    type: "patchwork:tool",
    id: "contact-inline",
    name: "Inline Contact Avatar",
    supportedDatatypes: ["contact"],
    async load(): Promise<ToolImplementation> {
      const { RepoContext } =
        await import("@automerge/automerge-repo-react-hooks");
      const { InlineContactAvatar } =
        await import("./components/InlineContactAvatar");
      const styles = await loadStyles();
      return (handle, element) => {
        addStyles(styles, element.ownerDocument?.head);
        const root = createRoot(element);
        root.render(
          <RepoContext.Provider value={element.repo}>
            <InlineContactAvatar docUrl={handle.url} />
          </RepoContext.Provider>
        );
        return () => root.unmount();
      };
    },
  },
];
