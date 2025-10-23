/// <reference lib="webworker" />
declare const self: SharedWorkerGlobalScope;
export {};

self.addEventListener("connect", (e: MessageEvent) => {
  configureRepoNetworkPort(e.ports[0]);
});

const repoPromise = (async () => {
  const { Repo } = await import("@automerge/automerge-repo");
  const { IndexedDBStorageAdapter, WebSocketClientAdapter } = await import(
    "@automerge/vanillajs"
  );
  return new Repo({
    storage: new IndexedDBStorageAdapter(),
    network: [new WebSocketClientAdapter("wss://sync3.automerge.org")],
    peerId: ("shared-worker-" + Math.round(Math.random() * 10000)) as any,
  });
})();

async function configureRepoNetworkPort(port: MessagePort) {
  port.addEventListener("message", (event) => {
    console.log(event);
  });
  const repo = await repoPromise;
  const { MessageChannelNetworkAdapter } = await import("@automerge/vanillajs");
  // be careful to not accidentally create a strong reference to port
  // that will prevent dead ports from being garbage collected
  repo.networkSubsystem.addNetworkAdapter(
    new MessageChannelNetworkAdapter(port, { useWeakRef: true })
  );
}
