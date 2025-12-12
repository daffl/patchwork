import { Plugin } from "@inkandswitch/patchwork-plugins";
import { toolify } from "@inkandswitch/patchwork-react";

export const plugins: Plugin<any>[] = [
  {
    type: "patchwork:tool",
    id: "document-title",
    name: "Document Title",
    icon: "Heading",
    supportedDatatypes: "*",
    async load() {
      const { DocumentTitle } = await import("./DocumentTitle");
      return toolify(DocumentTitle);
    },
    unlisted: true,
  },
  {
    type: "patchwork:tool",
    id: "add-doc-to-sidebar-button",
    name: "Add doc to sidebar button",
    icon: "Plus",
    supportedDatatypes: "*",
    async load() {
      const { AddDocToSidebarButton } = await import("./AddDocToSidebarButton");
      return toolify(AddDocToSidebarButton);
    },
    unlisted: true,
  },
  {
    type: "patchwork:tool",
    id: "spacer",
    name: "Spacer",
    icon: "Spacer",
    supportedDatatypes: "*",
    async load() {
      const { renderSpacer } = await import("./Spacer.js");
      return renderSpacer;
    },
    unlisted: true,
  },
  {
    type: "patchwork:tool",
    id: "back-link-button",
    name: "Back Link Button",
    icon: "ArrowLeft",
    supportedDatatypes: "*",
    async load() {
      const { BackLinkButton } = await import("./BackLinkButton");
      return toolify(BackLinkButton);
    },
    unlisted: true,
  },
];
