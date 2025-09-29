import * as Automerge from "@automerge/automerge";
import {
  AutomergeUrl,
  stringifyAutomergeUrl,
  encodeHeads,
} from "@automerge/automerge-repo";
import { getAccount } from "@patchwork/rootstock";
import "./styles/global.css";

import setupServiceWorker from "@patchwork/service-worker/setup";

const serviceWorker = await setupServiceWorker();

const rootstock = await import("@patchwork/rootstock");

const { repo, moduleWatcher } = await rootstock.start({ serviceWorker });

const account = await getAccount(repo);
console.log("loaded account", account.handle.doc());

// load account tool
console.log("loading account tool!!!");

// construct url with heads
const miniPatchworkToolDocHandle = await repo.find(
  "automerge:25TUrzoFnaNdpBs5EzDDKd3CsWUd" as AutomergeUrl
);
const miniPatchworkToolDocHeads = encodeHeads(
  Automerge.getHeads(miniPatchworkToolDocHandle.doc())
);
const miniPatchworkToolDocUrl = stringifyAutomergeUrl({
  documentId: miniPatchworkToolDocHandle.documentId,
  heads: miniPatchworkToolDocHeads,
});

await moduleWatcher.registerModule(miniPatchworkToolDocUrl);
console.log("done loading account tool!!!");

const rootElement = document.getElementById("root")!;

rootElement.setAttribute("doc-url", account.handle.url);
rootElement.setAttribute("tool-id", "account");
