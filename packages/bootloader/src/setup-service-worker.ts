export interface HandoffRequest {
  url: string;
  headers: Record<string, string>;
  method: string;
  destination: RequestDestination;
  referrer: string;
}

export interface HandoffResponse {
  body?: string | Uint8Array<ArrayBuffer>;
  /** defaults to 200 */
  status?: number;
  headers?: [string, string][] | Record<string, string>;
  /**
   * should this be cached?
   * can be a number to indicate max age.
   * @default {true} */
  cache?: boolean | number;
}

export interface HandoffRequestMessage {
  id: number;
  type: "request";
  request: HandoffRequest;
}

export interface HandoffResponseMessage {
  id: number;
  type: "response";
  response: HandoffResponse;
}

export type HandoffHandler = (
  href: string,
  request: HandoffRequest
) => Promise<HandoffResponse | void | Uint8Array<ArrayBuffer> | string>;

export type SetupServiceWorkerOptions = {
  /**
   * The public path to the service worker file.
   * Defaults to `/service-worker.js`
   */
  path?: string;
};

const key = "patchworkServiceWorkerCacheVersion";

function bumpServiceWorkerCacheVersion() {
  const version = new Date() + "@main";
  localStorage.setItem(key, version);
}

function getOrCreateServiceWorkerCacheVersion() {
  const existing = localStorage.getItem(key);
  if (existing) {
    return existing;
  }
  return bumpServiceWorkerCacheVersion();
}

function setServiceWorkerCacheName(sw: ServiceWorker | null) {
  if (!sw) {
    throw new Error("no service worker!");
  }
  sw.postMessage({
    type: "cachename",
    cachename: getOrCreateServiceWorkerCacheVersion(),
  });
}

export function bumpServiceWorkerCache(
  sw = navigator.serviceWorker.controller
) {
  console.log("bumping");
  bumpServiceWorkerCacheVersion();
  setServiceWorkerCacheName(sw);
}

export default async function setupServiceWorker(
  handler: HandoffHandler,
  options?: SetupServiceWorkerOptions
) {
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    console.log(
      "%cNew service worker activated, reloading",
      "color: pink; font-weight: bold"
    );
    bumpServiceWorkerCache(navigator.serviceWorker.controller);
    location.reload();
  });

  navigator.serviceWorker.addEventListener("message", async (event) => {
    if (event.data.type == "request") {
      const requestMessage: HandoffRequestMessage = event.data;
      const source = event.source;

      if (!source) {
        throw new TypeError("can't operate without a source");
      }

      try {
        const response = await handler(
          requestMessage.request.url,
          requestMessage.request
        );
        if (!response) {
          source.postMessage({
            id: requestMessage.id,
            type: "response",
            response: {
              body: "Not handled",
              status: 421,
            },
          } satisfies HandoffResponseMessage);
          return;
        }

        const simple =
          response instanceof Uint8Array || typeof response == "string";
        const body = simple ? response : response.body;
        const transferable = body instanceof Uint8Array;

        source.postMessage(
          {
            id: requestMessage.id,
            type: "response",
            response: {
              body,
              status: simple ? 200 : (response.status ?? 200),
              headers: simple ? {} : (response.headers ?? {}),
              cache: simple ? true : (response.cache ?? true),
            },
          } satisfies HandoffResponseMessage,
          { transfer: transferable ? [body.buffer] : [] }
        );
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        console.error(error);
        source.postMessage({
          type: "response",
          id: event.data.id,
          response: {
            body: [error.message, cause, error.stack].join("\n"),
            status: 500,
          },
        } satisfies HandoffResponseMessage);
      }
    }
  });

  const existingSw = await navigator.serviceWorker.getRegistration();

  return navigator.serviceWorker
    .register(options?.path ?? "/service-worker.js")
    .then(async (sw) => {
      if (!existingSw?.active) {
        bumpServiceWorkerCache(sw.installing);
        queueMicrotask(() => location.reload());
        return sw.active!;
      }
      sw.active && setServiceWorkerCacheName(sw.active);
      console.log(
        "Service worker registered, loading %cPatchwork.%cSystem!",
        "font-weight: bold; color: #3c9;",
        "font-weight: bold; color: #000;"
      );
    });
}
