import { toolify } from "../../lib/toolify";
import { type DocHandle } from "@automerge/automerge-repo";
import { z } from "zod";

export const plugins = [
  {
    type: "patchwork:tool",
    id: "markdown",
    name: "Markdown",
    icon: "FileText",
    supportedDataTypes: ["markdown"],
    async load() {
      const { MarkdownEditor } = await import("./MarkdownEditor");
      return toolify(MarkdownEditor);
    },
  },
  {
    type: "patchwork:datatype",
    id: "markdown",
    name: "Markdown",
    icon: "FileText",
    async load() {
      const { MarkdownDataType } = await import("./datatype");
      return MarkdownDataType;
    },
  },
  {
    type: "patchwork:action",
    id: "markdown-append-date",
    name: "Append Date",
    icon: "CirclePlus",
    supportedDataTypes: ["markdown"],
    module: {
      argsSchema: (_doc: any) => {
        return z.object({
          content: z
            .string()
            .optional()
            .describe("Content to append after date"),
        });
      },
      default: (
        handle: DocHandle<{ content: string }>,
        _repo: any,
        args?: { content?: string }
      ) => {
        handle.change((d) => {
          const timestamp = new Date().toISOString();
          d.content += `\n\n${timestamp}`;
          if (args?.content) {
            d.content += `\n${args.content}`;
          }
        });
      },
    },
  },
];
