import type { DocHandle, Repo } from "@automerge/automerge-repo";
import type { LoadedPlugin, PluginDescription } from "../registry/index.js";
import type { z } from "zod";

export type ActionImplementation<T = unknown, Args = any> = {
  argsSchema?: (doc: T) => z.ZodObject<any>;
  isApplicable?: (doc: T) => boolean;
  default: (
    handle: DocHandle<T>,
    repo: Repo,
    args?: Args
  ) => void | Promise<void>;
};

export type ActionDescription = PluginDescription & {
  id: string;
  type: "patchwork:action";
  supportedDataTypes: "*" | string[];
  name: string;
};

export type Action = LoadedPlugin<ActionDescription, ActionImplementation>;
