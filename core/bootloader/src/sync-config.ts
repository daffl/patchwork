/**
 * Subduction `serviceName` for the tab↔worker MessageChannel connection. The
 * tab connects (`role: "connect"`) and the SharedWorker accepts
 * (`role: "accept"`) under this shared name; Subduction pairs the two ends by
 * it, so both sides MUST agree.
 */
export const SUBDUCTION_SERVICE_NAME = "patchwork-tab-worker";

/** localStorage key: optional override for the classic sync WebSocket URL. */
export const CLASSIC_SYNC_SERVER_KEY = "patchworkClassicSyncServer";

export const DEFAULT_CLASSIC_SYNC_SERVER = "wss://sync3.automerge.org";

export function readClassicSyncServer(
  storage: Pick<Storage, "getItem"> = globalThis.localStorage
): string {
  const override = storage.getItem(CLASSIC_SYNC_SERVER_KEY)?.trim();
  if (!override) return DEFAULT_CLASSIC_SYNC_SERVER;
  if (!/^wss?:\/\//.test(override)) {
    console.warn(
      `ignoring invalid ${CLASSIC_SYNC_SERVER_KEY} in localStorage: ${override}; using ${DEFAULT_CLASSIC_SYNC_SERVER}`
    );
    return DEFAULT_CLASSIC_SYNC_SERVER;
  }
  return override;
}

export type ConnectClassicSyncMessage = {
  type: "connect-classic-sync";
  server: string;
};
