import {
  AutomergeUrl,
  StorageAdapterInterface,
} from "@automerge/automerge-repo";
import { Keyhive } from "@keyhive/keyhive/slim";
import { KeyhiveNetworkAdapter } from "@automerge/automerge-keyhive-network-adapter";
import { Active } from "./active";
import { SyncServer } from "./sync-server";

export type Identity = {
  identityDocUrl: AutomergeUrl;
  identitiesDocUrl: AutomergeUrl;
  active: Active;
  keyhive: Keyhive;
  keyhiveStorage: StorageAdapterInterface;
  keyhiveAdapter: KeyhiveNetworkAdapter;
  storeKeyhive: (kh: Keyhive, shouldSync?: boolean) => Promise<void>;
  syncServer: SyncServer;
};
