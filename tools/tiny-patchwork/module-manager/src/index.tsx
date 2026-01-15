import "./index.css";
import { render } from "solid-js/web";
import type { ModuleSettingsDoc } from "@inkandswitch/patchwork-filesystem";
import { type ToolImplementation } from "@inkandswitch/patchwork-plugins";
// TODO: iterate through module settings file
// import type { TinyPatchworkAccountDoc } from "./types.ts";

function addStyles(element: HTMLElement, textContent: string) {
  const id = "sideboard-styles";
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
    id: "module-settings-manager",
    type: "patchwork:tool",
    name: "Module Settings Manager",
    icon: "Settings",
    supportedDatatypes: ["patchwork:module-settings", "my-tools"],
    async load(): Promise<ToolImplementation<ModuleSettingsDoc>> {
      const { ModuleSettings } =
        await import("./module-settings/module-settings.tsx");
      const styles = await loadStyles();
      return function (handle, element) {
        addStyles(element, styles);
        return render(
          () => (
            <ModuleSettings
              handle={handle}
              repo={element.repo}
              element={element}
            />
          ),
          element
        );
      };
    },
  },
];
