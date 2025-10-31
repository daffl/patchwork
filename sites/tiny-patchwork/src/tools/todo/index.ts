import { Plugin } from "@patchwork/plugins";
import { type DocHandle } from "@automerge/automerge-repo";
import { z } from "zod";
import { TodoDoc } from "./Todo";

export const plugins: Plugin<any>[] = [
  {
    type: "patchwork:tool",
    id: "todo",
    name: "Todo List",
    icon: "ListTodo",
    supportedDataTypes: ["todo"],
    async load() {
      const { renderTodoEditor } = await import("./Todo");
      return renderTodoEditor;
    },
  },
  {
    type: "patchwork:datatype",
    id: "todo",
    name: "Todo List",
    icon: "ListTodo",
    async load() {
      const { TodoDataType } = await import("./datatype");
      return TodoDataType;
    },
  },
  {
    type: "patchwork:action",
    id: "todo-add",
    name: "Add Todo",
    icon: "Plus",
    supportedDataTypes: ["todo"],
    module: {
      argsSchema: () => {
        return z.object({
          description: z.string().describe("The todo item description"),
          done: z
            .boolean()
            .optional()
            .default(false)
            .describe("Whether the todo is completed"),
        });
      },
      default: (
        handle: DocHandle<TodoDoc>,
        _repo: any,
        args: { description: string; done?: boolean }
      ) => {
        handle.change((d) => {
          d.todos.push({
            id: crypto.randomUUID(),
            description: args.description,
            done: args.done ?? false,
          });
        });
      },
    },
  },
  {
    type: "patchwork:action",
    id: "todo-remove",
    name: "Remove Todo",
    icon: "Trash2",
    supportedDataTypes: ["todo"],
    module: {
      argsSchema: (doc: TodoDoc) => {
        const max = Math.max(0, doc.todos.length - 1);
        return z.object({
          index: z
            .number()
            .int()
            .min(0)
            .max(max)
            .describe("The index of the todo to remove"),
        });
      },
      default: (
        handle: DocHandle<TodoDoc>,
        _repo: any,
        args: { index: number }
      ) => {
        handle.change((d) => {
          if (args.index >= 0 && args.index < d.todos.length) {
            d.todos.splice(args.index, 1);
          }
        });
      },
    },
  },
  {
    type: "patchwork:action",
    id: "todo-toggle",
    name: "Toggle Todo",
    icon: "Check",
    supportedDataTypes: ["todo"],
    module: {
      argsSchema: (doc: TodoDoc) => {
        const max = Math.max(0, doc.todos.length - 1);
        return z.object({
          index: z
            .number()
            .int()
            .min(0)
            .max(max)
            .describe("The index of the todo to toggle"),
        });
      },
      default: (
        handle: DocHandle<TodoDoc>,
        _repo: any,
        args: { index: number }
      ) => {
        handle.change((d) => {
          if (args.index >= 0 && args.index < d.todos.length) {
            d.todos[args.index].done = !d.todos[args.index].done;
          }
        });
      },
    },
  },
  {
    type: "patchwork:action",
    id: "todo-set-done",
    name: "Set Todo State",
    icon: "CheckSquare",
    supportedDataTypes: ["todo"],
    module: {
      argsSchema: (doc: TodoDoc) => {
        const max = Math.max(0, doc.todos.length - 1);
        return z.object({
          index: z
            .number()
            .int()
            .min(0)
            .max(max)
            .describe("The index of the todo to update"),
          done: z
            .boolean()
            .describe("Whether the todo should be marked as done"),
        });
      },
      default: (
        handle: DocHandle<TodoDoc>,
        _repo: any,
        args: { index: number; done: boolean }
      ) => {
        handle.change((d) => {
          if (args.index >= 0 && args.index < d.todos.length) {
            d.todos[args.index].done = args.done;
          }
        });
      },
    },
  },
  {
    type: "patchwork:action",
    id: "todo-clear-completed",
    name: "Clear Completed Todos",
    icon: "Eraser",
    supportedDataTypes: ["todo"],
    module: {
      argsSchema: (_doc: any) => {
        return z.object({});
      },
      default: (handle: DocHandle<TodoDoc>, _repo: any) => {
        handle.change((d) => {
          d.todos = d.todos.filter((t) => !t.done);
        });
      },
    },
  },
];
