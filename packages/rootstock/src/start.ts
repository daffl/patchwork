import * as Automerge from "@automerge/automerge";
import {
  AutomergeUrl,
  DocHandle,
  isValidAutomergeUrl,
  PeerId,
  Repo,
  StorageId,
  UrlHeads,
  MessageChannelNetworkAdapter,
  IndexedDBStorageAdapter,
  StorageAdapterInterface,
  WebSocketClientAdapter,
} from "@automerge/vanillajs";
import { ModuleWatcher } from "./modules";
import { getAccount } from "./account";
import { KeyhiveNetworkAdapter } from "@automerge/automerge-keyhive-network-adapter";
import {
  createStoreKeyhive,
  findIdentities,
  Identity,
  initializeIdentity,
  initializeKeyhive,
  loadIdentityDocUrl,
} from "@patchwork/rootstock-identity";
import * as keyhive from "@keyhive/keyhive/slim";
// @ts-expect-error
import { wasmBase64 } from "@keyhive/keyhive/keyhive_wasm.base64.js";
keyhive.initFromBase64Wasm(wasmBase64);

window.Automerge = Automerge;

declare global {
  interface Window {
    Automerge: typeof import("@automerge/automerge");
    repo: import("@automerge/automerge-repo").Repo;
    moduleWatcher: ModuleWatcher;
    identity: Identity;
  }
}

let globalMessageChannel: MessageChannel | undefined;
let globalMessageChannelAdapter: MessageChannelNetworkAdapter | undefined;
// global author for dochandle monkey patching
let globalAuthor: AutomergeUrl;

export interface RootstockOptions {
  serviceWorker: ServiceWorker;
  storageId?: StorageId;
  /**
   * Peer id prefix is added to both the peer id of the client and the service
   * worker to make it easier to grep for logs that are related to your own
   * changes / sync state
   */
  peerIdPrefix?: PeerId;
  moduleSettingsUrl?: AutomergeUrl;
}

declare global {
  interface Window {
    __ROOTSTOCK_VERSION__: {
      gitHash: string;
      buildTimestamp: number;
    };
  }
}

let started = false;
export default async function start(options: RootstockOptions) {
  if (started) {
    throw new Error("Rootstock is already started");
  }

  // This case should never happen
  // if the service worker is not defined here either the initialization failed
  // or we found a new case that we haven't considered yet
  if (!options.serviceWorker) {
    throw new Error("serviceWorker is a required option");
  }

  started = true;

  console.info(
    `Running commit ${window.__ROOTSTOCK_VERSION__?.gitHash}, built ${getRelativeTime(window.__ROOTSTOCK_VERSION__?.buildTimestamp)}`
  );

  const storageId =
    options.storageId ??
    import.meta.env.ROOTSTOCK_STORAGE_ID ??
    ("a565270c-bf7c-4df9-a531-f6be1d3152f0" as StorageId);

  // TODO(chee): will this come from your identity document?
  // const peerIdPrefix =
  //   options.peerIdPrefix ??
  //   import.meta.env.ROOTSTOCK_PEER_ID_PREFIX ??
  //   localStorage.getItem("PEER_ID_PREFIX");

  // TODO(chee): this will probably come from your identity document
  const moduleSettingsUrl =
    options.moduleSettingsUrl ??
    import.meta.env.ROOTSTOCK_MODULE_SETTINGS_URL ??
    localStorage.getItem("moduleSettingsUrl") ??
    ("automerge:3n51DZbA1FRwHAV8K2sW1g2aA3P2" as AutomergeUrl);

  if (!isValidAutomergeUrl(moduleSettingsUrl)) {
    throw new Error("Invalid module settings URL");
  }

  globalMessageChannel = new MessageChannel();
  globalMessageChannelAdapter = new MessageChannelNetworkAdapter(
    globalMessageChannel.port1
  );

  console.log("establishMessageChannel: initial startup");
  options.serviceWorker.postMessage(
    {
      type: "INIT",
    },
    [globalMessageChannel!.port2]
  );

  // Service workers stop on their own, which breaks sync.
  // Here we ping the service worker while the tab is running
  // to keep it alive (and make it restart if it did stop.)
  setInterval(() => {
    options.serviceWorker.postMessage({ type: "PING" });
  }, 5000);

  const {
    active,
    keyhive,
    network,
    storage,
    peerId,
    syncServer,
    contactCardJson,
    individual,
  } = await initializeKeyhive({
    network: new WebSocketClientAdapter("wss://keyhive.sync.automerge.org"),
    storage: new IndexedDBStorageAdapter(),
    peerIdSuffix: Math.random().toString(36).slice(2),
  });

  const storeKeyhive = createStoreKeyhive(network, storage);
  const repo = new Repo({
    network: [network],
    storage,
    peerId,
    enableRemoteHeadsGossiping: true,
  });
  window.repo = repo;
  const identitiesHandle = await findIdentities({ repo, syncServer });
  const identityDocUrl = await loadIdentityDocUrl({ active, storage, repo });

  const identity: Identity = {
    identityDocUrl: identityDocUrl,
    identitiesDocUrl: identitiesHandle.url,
    active: active,
    keyhive: keyhive,
    keyhiveStorage: storage,
    keyhiveAdapter: network,
    storeKeyhive: storeKeyhive,
    syncServer: syncServer,
  };
  identity.active.contactCard = contactCardJson;
  identity.active.individual = individual;

  window.identity = identity;

  // we need to subscribe to the storage id of the sync server before we boot up patchwork
  // so we don't miss any remote heads updates
  // TODO: fix this in automerge-repo
  repo.subscribeToRemotes([storageId]);

  // Re-establish the MessageChannel if the controlling service worker changes.
  navigator.serviceWorker.addEventListener("controllerchange", (event) => {
    const newServiceWorker = (event.target as ServiceWorkerContainer)
      .controller!;
    // controllerchange is fired after a new service worker is installed
    // even if we wait above in setupServiceWorker() until the service worker state changes to activated.
    // To make sure we don't call establishMessageChannel twice check if this is actually a new service worker
    if (newServiceWorker !== options.serviceWorker) {
      console.log(
        "i should handle controllerchange to new service worker but i'm broken"
      );
    }
  });

  navigator.serviceWorker.addEventListener("message", (event) => {
    switch (event.data.type) {
      case "SERVICE_WORKER_RESTARTED":
        // Re-establish the MessageChannel if the service worker restarts
        console.log("i should handle service worker restart but i'm broken");
        break;
    }
  });

  await setupAccount({ repo });
  monkeyPatchDocHandle();

  const moduleWatcher = new ModuleWatcher(repo.create({}).url, [], repo);
  window.moduleWatcher = moduleWatcher;

  defineRootstockToolElement();

  return { repo, moduleWatcher };
}

async function setupAccount(options: { repo: Repo }) {
  const account = await getAccount(options.repo);
  globalAuthor = account.contactHandle.url;

  account.on("change", () => {
    globalAuthor = account.contactHandle.url;
  });

  return account;
}

/** Here we monkey patch the DocHandle to
 *  always add the currently logged in user as author
 *  and the current timestamp as metadata to each change.
 *
 *  Eventually, we would like to ship this functionality directly
 *  inside automerge-repo, but that's currently blocked on having a
 *  more efficient approach to storing change metadata in Automerge.
 *
 *  Once that's done we should remove this monkey patch.
 */
function monkeyPatchDocHandle() {
  const oldChange = DocHandle.prototype.change;
  DocHandle.prototype.change = function <T>(
    callback: Automerge.ChangeFn<T>,
    options: Automerge.ChangeOptions<T> = {}
  ) {
    const optionsWithAttribution: Automerge.ChangeOptions<T> = {
      time: Date.now(),
      message: JSON.stringify({ author: globalAuthor }),
      ...options,
    };
    oldChange.call(
      this,
      callback,
      optionsWithAttribution as Automerge.ChangeOptions<any>
    );
  };

  const oldChangeAt = DocHandle.prototype.changeAt;
  DocHandle.prototype.changeAt = function <T>(
    heads: UrlHeads,
    callback: Automerge.ChangeFn<T>,
    options: Automerge.ChangeOptions<T> = {}
  ) {
    const optionsWithAttribution: Automerge.ChangeOptions<T> = {
      time: Date.now(),
      message: JSON.stringify({ author: globalAuthor }),
      ...options,
    };
    return oldChangeAt.call(
      this,
      heads,
      callback,
      optionsWithAttribution as Automerge.ChangeOptions<any>
    );
  };
}

async function defineRootstockToolElement() {
  // Register the custom element in a try/catch for HMR support
  try {
    const { RootstockTool } = await import("./elements/rootstock-tool");
    if (!customElements.get("rootstock-tool")) {
      customElements.define("rootstock-tool", RootstockTool);
      console.log("Registered rootstock-tool custom element");
    }
  } catch (err) {
    console.warn("Failed to register rootstock-tool custom element:", err);
  }
}

function getRelativeTime(timestampMs: number): string {
  const nowUtc = Date.now();
  const diffMs = nowUtc - timestampMs;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) {
    return diffSeconds <= 1 ? "just now" : `${diffSeconds} seconds ago`;
  } else if (diffMinutes < 60) {
    return diffMinutes === 1 ? "1 minute ago" : `${diffMinutes} minutes ago`;
  } else if (diffHours < 24) {
    return diffHours === 1 ? "1 hour ago" : `${diffHours} hours ago`;
  } else if (diffDays === 1) {
    return "yesterday";
  } else {
    return `${diffDays} days ago`;
  }
}
