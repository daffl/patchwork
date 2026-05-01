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

// Published tools are registered in this module-settings doc via
// `pnpm register` from each tool's own repo (see patchwork-tools and
// patchwork-core). Can be overridden for development or forked tool sets
// by setting `localStorage.defaultToolsUrl` to another automerge: URL.
const DEFAULT_MODULES_URL =
  "automerge:2uZrhZ7G2NJxryZSMWSdDNFCke8C" as AutomergeUrl;

initKeyhiveWasm();

const sw = await setupServiceWorker({
  subductionEndpoints: ["ws://localhost:3030"],
  // subductionEndpoints: ["ws://104.248.114.115:3030"],
  moduleSettingsUrls: [DEFAULT_MODULES_URL],
  siteName: "tiny-patchwork",
});
if (!sw) throw new Error("Failed to set up service worker");

const hive = await initializeAutomergeRepoKeyhive({
  storage: new IndexedDBStorageAdapter("tiny-patchwork-keyhive"),
  peerIdSuffix: "tiny-patchwork" + Math.random().toString(36).slice(2),
  networkAdapter: new MessageChannelNetworkAdapter(sw.port),
  automaticArchiveIngestion: true,
  cachingMode: "periodic",
  onlyShareWithHardcodedServerPeerId: false,
});

await bootPatchworkSite({
  defaultModulesUrl: DEFAULT_MODULES_URL,
  accountStorageKey: "tinyPatchworkKeyhiveAccountUrl",
  titleSuffix: "patchwork",
  hive,
});
