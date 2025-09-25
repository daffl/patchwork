import {
  AutomergeUrl,
  DocHandle,
  NetworkAdapter,
  PeerId,
  Repo,
  StorageAdapterInterface,
} from "@automerge/automerge-repo";
import { Identity } from "./identity";
// import { WebSocketClientAdapter } from "@automerge/automerge-repo-network-websocket";
import {
  KeyhiveNetworkAdapter,
  peerIdFromSigner,
} from "@automerge/automerge-keyhive-network-adapter";
import { getOrCreateIdentities, IdentitiesDocument } from "./identities";
import { loadOrGenerateActive } from "./active";
import { loadOrGenerateKeyhive, saveKeyhiveWithHash } from "./keyhive";
import { Individual, Keyhive } from "@keyhive/keyhive/slim";
import {
  addServerToIdentitiesDoc,
  syncServerFromContactCard,
} from "./sync-server";

export * from "./active";
export * from "./identity";
export * from "./identities";
export * from "./sync-server";

export type IdentityDocument = {
  id: string;
  app: Record<any, any>;
};

export async function initializeIdentity(
  networkAdapter: NetworkAdapter,
  storageAdapter: StorageAdapterInterface,
  repoBuilder: (
    peerId: PeerId,
    syncServerPeerId: PeerId,
    keyhiveAdapter: KeyhiveNetworkAdapter,
    storageAdapter: StorageAdapterInterface
  ) => Repo,
  peerIdSuffix: string = ""
): Promise<[Identity, Repo]> {
  const active = await loadOrGenerateActive(storageAdapter);
  const keyhive = await loadOrGenerateKeyhive(
    storageAdapter,
    active.signer,
    console.log
  );
  const contactCard = await keyhive.contactCard();
  const contactCardJson = contactCard.toJson();
  console.log(`ContactCard: ${contactCardJson}`);
  const individual: Individual = keyhive.receiveContactCard(contactCard);
  const peerId = peerIdFromSigner(active.signer, peerIdSuffix);

  // Server contact card is currently just hardcoded for the demo
  const serverContactCardJson =
    '{"Rotate":{"payload":{"old":[73,163,230,244,111,233,153,119,133,211,134,237,111,36,52,131,22,50,54,144,150,45,227,235,128,36,33,217,190,198,55,75],"new":[109,115,204,144,178,114,182,238,113,124,4,139,249,76,220,44,128,104,194,68,187,184,82,241,94,145,104,198,159,122,186,43]},"issuer":[215,244,30,111,15,78,235,218,7,241,63,222,141,131,33,22,234,116,180,208,97,235,210,55,202,209,170,178,98,37,223,159],"signature":[178,64,85,76,51,199,196,151,129,14,191,53,127,191,34,223,97,238,95,109,118,179,152,17,205,188,204,177,116,166,147,231,192,201,48,137,19,214,180,45,108,104,34,8,14,63,115,139,215,142,4,179,233,89,150,218,174,168,107,23,8,109,228,6]}}';
  const syncServer = await syncServerFromContactCard(
    serverContactCardJson,
    keyhive
  );

  // const wsClientAdapter = new WebSocketClientAdapter("wss://keyhive.sync.automerge.org");
  const keyhiveAdapter = new KeyhiveNetworkAdapter(
    networkAdapter,
    active.signer
  ); //, syncServer.peerId);

  const repo = repoBuilder(
    peerId,
    syncServer.peerId,
    keyhiveAdapter,
    storageAdapter
  );

  // FIXME: Hard-coding the identities Automerge URL for now
  // const identitiesDocUrl = await getOrCreateIdentities(repo, serverContactCardJson)
  // console.log("id doc url: " + identitiesDocUrl)
  const identitiesDocUrl =
    "automerge:3e5vV2ra9Ud8C4FcyUZqnAk8uL4G" as AutomergeUrl;
  const identities: DocHandle<IdentitiesDocument> =
    await repo.find(identitiesDocUrl);

  identities.change((doc: IdentitiesDocument) => {
    addServerToIdentitiesDoc(syncServer, doc);
  });

  let maybeUrlBytes = await storageAdapter.load(["identityDocUrl"]);
  let identityDocUrl: AutomergeUrl;
  if (maybeUrlBytes) {
    identityDocUrl = new TextDecoder().decode(maybeUrlBytes) as AutomergeUrl;
  } else {
    const identityHandle: DocHandle<IdentityDocument> = repo.create({
      id: active.peerId as string,
      app: {},
    });
    identityDocUrl = identityHandle.url;
    await storageAdapter.save(
      ["identityDocUrl"],
      new TextEncoder().encode(identityDocUrl)
    );
  }
  if (!identityDocUrl) {
    throw new Error("Identity document not found and could not be created");
  }

  const storeKeyhive = async (kh: Keyhive, shouldSync: boolean = true) => {
    await saveKeyhiveWithHash(kh, storageAdapter);
    if (shouldSync) {
      keyhiveAdapter.syncKeyhive(kh);
    }
  };

  const identity: Identity = {
    identityDocUrl: identityDocUrl,
    identitiesDocUrl: identitiesDocUrl,
    active: active,
    keyhive: keyhive,
    keyhiveStorage: storageAdapter,
    keyhiveAdapter: keyhiveAdapter,
    storeKeyhive: storeKeyhive,
    syncServer: syncServer,
  };
  identity.active.contactCard = contactCardJson;
  identity.active.individual = individual;

  return [identity, repo];
}
