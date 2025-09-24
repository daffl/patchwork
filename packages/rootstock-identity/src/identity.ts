import { AutomergeUrl } from "@automerge/automerge-repo";
import { Keyhive } from "@keyhive/keyhive";
import { StateDB } from "./db";
import { KeyhiveArchiveBytes } from "./keyhive";
import { KeyhiveNetworkAdapter } from "@automerge/automerge-keyhive-network-adapter";
import { Active } from "./active";
import { SyncServer } from "./sync-server";


export type Identity = {
  identityDocUrl: AutomergeUrl,
  identitiesDocUrl: AutomergeUrl,
  active: Active,
  keyhive: Keyhive,
  keyhiveDB: StateDB<KeyhiveArchiveBytes>,
  keyhiveAdapter: KeyhiveNetworkAdapter,
  syncServer: SyncServer,
  activeDB: StateDB<Active>,
}
