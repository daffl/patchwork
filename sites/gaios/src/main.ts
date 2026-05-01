import "./global.css";

import {
  IndexedDBStorageAdapter,
  MessageChannelNetworkAdapter,
} from "@automerge/vanillajs";
import type { AutomergeUrl } from "@automerge/automerge-repo";
import setupServiceWorker from "@inkandswitch/patchwork-bootloader";
import { bootPatchworkSite } from "@inkandswitch/patchwork-bootloader/site";
import {
  initKeyhiveWasm,
  initializeAutomergeRepoKeyhive,
} from "@automerge/automerge-repo-keyhive";

const DEFAULT_MODULES_URL =
  "automerge:3XRXFS96oVXe5D4joMyQWAfNeFNN" as AutomergeUrl;

initKeyhiveWasm();

const sw = await setupServiceWorker({
  subductionEndpoints: ["ws://localhost:3030"],
  // subductionEndpoints: ["ws://104.248.114.115:3030"],
  moduleSettingsUrls: [DEFAULT_MODULES_URL],
  siteName: "gaios",
});
if (!sw) throw new Error("Failed to set up service worker");

const hive = await initializeAutomergeRepoKeyhive({
  storage: new IndexedDBStorageAdapter("gaios-keyhive"),
  peerIdSuffix: "gaios" + Math.random().toString(36).slice(2),
  networkAdapter: new MessageChannelNetworkAdapter(sw.port),
  automaticArchiveIngestion: true,
  cachingMode: "periodic",
  onlyShareWithHardcodedServerPeerId: false,
});

await bootPatchworkSite({
  defaultModulesUrl: DEFAULT_MODULES_URL,
  accountStorageKey: "gaiosKeyhiveAccountUrl",
  previousUrlsStorageKey: "gaiosPreviousAccountUrls",
  titleSuffix: "GAIOS",
  hive,
});
