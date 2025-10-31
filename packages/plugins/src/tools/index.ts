import type {
  AutomergeUrl,
  DocHandle,
  DocHandleEvents,
  Repo,
} from "@automerge/automerge-repo";
import type { LoadedPlugin, PluginDescription } from "../registry/index.js";

import type { initializeKeyhive } from "@automerge/automerge-repo-keyhive";
import type EventEmitter from "eventemitter3";
type AutomergeRepoKeyhive = Awaited<ReturnType<typeof initializeKeyhive>>;

export type ToolImplementation<T = unknown> = ToolRender<T>;

export type PatchworkDocHandleOn = DocHandle<any>["on"];
export type PatchworkDocHandle<T> = Pick<
  DocHandle<T>,
  "change" | "doc" | "url"
> &
  EventEmitter<Pick<DocHandleEvents<T>, "change">>;

export type PatchworkRepo = {
  find: <T>() => Promise<PatchworkDocHandle<T>>;
  create2: <T>(init: T) => PatchworkDocHandle<T>;
};

// todo(chee): repo and hive on here might be temporary, think about it
export type ToolElement = HTMLElement & {
  repo: PatchworkRepo;
  hive?: AutomergeRepoKeyhive;
};

// todo this shape should be (handle, element) and the extras should come
// from elsewhere
export type ToolRender<T = unknown> = (
  handle: PatchworkDocHandle<T>,
  element: ToolElement
) => () => void;

// todo this will be in the package.json
export type ToolDescription = PluginDescription & {
  id: string;
  type: "patchwork:tool";
  supportedDataTypes: "*" | string[];
  name: string;
  icon?: string;
};

export type Tool = LoadedPlugin<ToolDescription, ToolImplementation>;

export type LegacyEditorProps = { docUrl: AutomergeUrl };
