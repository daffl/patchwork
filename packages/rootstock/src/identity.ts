import { AutomergeUrl } from "@automerge/automerge-repo";
import { Keyhive } from "@keyhive/keyhive";
import { StateDB } from "./keyhive/db";
import { KeyhiveArchiveBytes } from "./keyhive/keyhive";
import { SyncServer } from "./sync-server";
import { KeyhiveNetworkAdapter } from "@automerge/automerge-keyhive-network-adapter";
import { Active } from "./keyhive/active";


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
