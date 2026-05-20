/**
 * Convenience function to register <isolated-patchwork-view> with all
 * dependencies wired up. Call this from your site's boot sequence.
 */

import type { Repo } from "@automerge/automerge-repo/slim";
import { newMessagePortRpcSession } from "capnweb";
import { registerIsolatedPatchworkViewElement } from "@inkandswitch/patchwork-elements";
import { createFilteredBridge } from "./filtered-bridge.js";
import { HostApi } from "./rpc.js";
import type { IframeApi } from "./rpc.js";

export interface SetupIsolatedViewParams {
  repo: Repo;
  resolveToolOrigin: (toolId: string) => string;
}

export function setupIsolatedPatchworkView(params: SetupIsolatedViewParams) {
  registerIsolatedPatchworkViewElement({
    repo: params.repo,
    resolveToolOrigin: params.resolveToolOrigin,
    createBridge: createFilteredBridge,
    setupRpc: (port, callbacks) => {
      const hostApi = new HostApi(
        callbacks.onRequestDocument,
        callbacks.onOpenDocument,
        callbacks.onMounted
      );
      const stub = newMessagePortRpcSession<IframeApi>(port, hostApi);
      return {
        navigate(docUrl: string, toolId: string) {
          stub.navigate(docUrl, toolId);
        },
      };
    },
  });
}
