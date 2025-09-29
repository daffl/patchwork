import { getAccount } from "@patchwork/rootstock";
import "./styles/global.css";

import setupServiceWorker from "@patchwork/service-worker/setup";

const serviceWorker = await setupServiceWorker();

const rootstock = await import("@patchwork/rootstock");

const { repo, moduleWatcher } = await rootstock.start({ serviceWorker });

const account = await getAccount(repo);

console.log("Account", account.handle.doc());

// const rootElement = document.getElementById("root")!;

// rootElement.setAttribute("doc-url", docUrl);
// toolId && rootElement.setAttribute("tool-id", toolId);
