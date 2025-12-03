import { Plugin } from "@inkandswitch/patchwork-plugins";
// @ts-expect-error no types
import { plugins as patchworkFramePlugins } from "@tiny-patchwork/patchwork-frame";
// @ts-expect-error no types
import { plugins as tabViewerPlugins } from "@tiny-patchwork/context-sidebar";
// @ts-expect-error no types
import { plugins as commentsViewPlugins } from "@tiny-patchwork/comments-view";
// @ts-expect-error no types
import { plugins as contextViewPlugins } from "@tiny-patchwork/context-view";

import "@patchwork/tldraw/style";
// @ts-expect-error no types
import { plugins as tldrawPlugins } from "@patchwork/tldraw";
// @ts-expect-error no types
import { plugins as frameConfiguratorPlugins } from "@tiny-patchwork/frame-configurator";
// @ts-expect-error no types
import { plugins as orionMarkwhen } from "@orion/markwhen";
// @ts-expect-error no types
import { plugins as codemirrorBasePlugins } from "@grjte/codemirror-base";
// @ts-expect-error no types
import { plugins as codemirrorEmbedPlugins } from "@grjte/codemirror-embed";
// @ts-expect-error no types
import { plugins as codemirrorMarkdownPlugins } from "@grjte/codemirror-markdown";
// @ts-expect-error no types
import { plugins as syncIndicatorPlugins } from "@tiny-patchwork/sync-indicator";
// @ts-expect-error no types
import { plugins as commandsPlugins } from "@orion/commands";
// @ts-expect-error no types
import { plugins as contactPlugins } from "@patchwork/contact";
import "@patchwork/contact/style.css";
// @ts-expect-error no types
import { plugins as accountPickerPlugins } from "@patchwork/account-picker";
import "@patchwork/account-picker/style.css";

export const plugins: Plugin<any>[] = [
  ...commandsPlugins,
  ...patchworkFramePlugins,
  ...tabViewerPlugins,
  ...commentsViewPlugins,
  ...tldrawPlugins,
  ...contextViewPlugins,
  ...frameConfiguratorPlugins,
  ...orionMarkwhen,
  ...syncIndicatorPlugins,
  ...codemirrorBasePlugins,
  ...codemirrorMarkdownPlugins,
  ...codemirrorEmbedPlugins,
  ...contactPlugins,
  ...accountPickerPlugins,
  {
    id: "folder",
    type: "patchwork:datatype",
    name: "Folder",
    async load() {
      return {
        init(doc: any) {
          doc.title = "New folder";
          doc.docs = [];
        },
        getTitle(doc: any) {
          return doc.title;
        },
        setTitle(doc: any, title: string) {
          doc.title = title;
        },
      };
    },
  },
];
