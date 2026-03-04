import type { Repo } from "@automerge/vanillajs/slim";
import type {
  HandoffHandler,
  HandoffRequestMessage,
  HandoffResponse,
  SetupServiceWorkerOptions,
} from "./types.js";
import debug from "debug";

const debugging = debug.enabled("patchwork:serviceworker");

const key = "patchworkServiceWorkerCacheVersion";

function bumpServiceWorkerCacheVersion() {
  const version = new Date().valueOf().toString(36);
  localStorage.setItem(key, version);
  return getServiceWorkerCacheVersion();
}

function getServiceWorkerCacheVersion() {
  return localStorage.getItem(key);
}

function getOrCreateServiceWorkerCacheVersion() {
  const existing = getServiceWorkerCacheVersion();
  if (existing) return existing;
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
  bumpServiceWorkerCacheVersion();
  setServiceWorkerCacheName(sw);
}

(window as any).bumpServiceWorkerCache = bumpServiceWorkerCache;

const encoder = new TextEncoder();

declare global {
  interface Window {
    repo: Repo;
  }
}

export default async function setupServiceWorker(
  handler: HandoffHandler,
  options?: SetupServiceWorkerOptions
) {
  navigator.serviceWorker.addEventListener(
    "controllerchange",
    async function () {
      console.log(
        "%cnew service worker. i'd imagine that refreshing would be a good idea, but... i'm scared",
        "color: pink; font-weight: bold"
      );
      // i don't think we need to bump the service worker cache when we deploy, it's chill
      //bumpServiceWorkerCache(navigator.serviceWorker.controller);
      // ensure we've saved docs before we reload
      await window.repo.flush?.();
      //location.reload();
    }
  );

  navigator.serviceWorker.addEventListener("message", async (event) => {
    if (event.data.type == "request") {
      const requestMessage: HandoffRequestMessage = event.data;
      const source = event.source;
      const reqUrl = requestMessage.request.url;
      const reqId = requestMessage.id;
      const reqDest = requestMessage.request.destination;

      console.log(
        `[setup] handoff request #${reqId} from SW:`,
        reqUrl,
        `destination=${reqDest || "(empty)"}`,
        `referrer=${requestMessage.request.referrer || "(none)"}`,
        `method=${requestMessage.request.method}`
      );

      if (!source) {
        console.error(
          `[setup] FATAL: no source on message event for #${reqId}: ${reqUrl}`,
          `— cannot send response back to service worker`
        );
        throw new TypeError("can't operate without a source");
      }

      function describeBody(body: unknown): string {
        if (body == null) return "null";
        if (body instanceof Uint8Array)
          return `Uint8Array(${body.byteLength} bytes)`;
        if (typeof body === "string")
          return `string(${body.length} chars, ${body.slice(0, 80)}${body.length > 80 ? "…" : ""})`;
        return `unknown(${typeof body})`;
      }

      async function send(
        response: HandoffResponse,
        transfer?: Transferable[]
      ) {
        const status = response.status ?? 200;
        console.log(
          `[setup] sending response #${reqId}:`,
          `status=${status}`,
          `body=${describeBody(response.body)}`,
          `cache=${response.cache !== false}`,
          `headers=${JSON.stringify(response.headers ?? {})}`,
          `url=${reqUrl}`
        );
        if (status >= 400) {
          console.warn(
            `[setup] error response #${reqId}: status=${status} for ${reqUrl}`,
            `body=${describeBody(response.body)}`
          );
        }
        source!.postMessage(
          {
            id: reqId,
            type: "response",
            response,
          },
          { transfer }
        );
      }

      const handlerStart = performance.now();

      try {
        const handoffResponse = await handler(
          requestMessage.request.url,
          requestMessage.request
        );

        const elapsed = (performance.now() - handlerStart).toFixed(1);

        if (!handoffResponse) {
          console.warn(
            `[setup] handler returned NOTHING for #${reqId}:`,
            reqUrl,
            `elapsed=${elapsed}ms`,
            `— sending empty response back to SW`
          );
          return source?.postMessage({
            id: reqId,
            type: "response",
          });
        }

        console.log(
          `[setup] handler resolved #${reqId} in ${elapsed}ms:`,
          `type=${typeof handoffResponse}`,
          handoffResponse instanceof Uint8Array
            ? `Uint8Array(${handoffResponse.byteLength} bytes)`
            : typeof handoffResponse === "string"
              ? `string(${handoffResponse.length} chars)`
              : `status=${(handoffResponse as HandoffResponse).status ?? 200}`,
          reqUrl
        );

        if (typeof handoffResponse == "string") {
          return send({ body: handoffResponse }, [handoffResponse]);
        }

        if (handoffResponse instanceof Uint8Array) {
          return send({ body: handoffResponse }, [handoffResponse.buffer]);
        }

        const { body: handoffBody, headers, status, cache } = handoffResponse;

        const body =
          handoffBody instanceof Uint8Array
            ? handoffBody
            : handoffBody && encoder.encode(handoffBody);

        send(
          { body, headers, status, cache },
          body instanceof Uint8Array ? [body.buffer] : undefined
        );
      } catch (handlerError) {
        const elapsed = (performance.now() - handlerStart).toFixed(1);
        const errMsg =
          handlerError instanceof Error
            ? handlerError.message
            : String(handlerError);
        const errStack =
          handlerError instanceof Error ? handlerError.stack : "";
        console.error(
          `[setup] handler THREW for #${reqId}:`,
          reqUrl,
          `elapsed=${elapsed}ms`,
          `error=${errMsg}`,
          `stack=${errStack}`
        );
        // Send an empty response so the SW doesn't hang forever waiting
        console.warn(
          `[setup] sending empty response for #${reqId} after handler error`,
          `— SW will see this as "handler returned nothing"`
        );
        source?.postMessage({
          id: reqId,
          type: "response",
        });
      }
    }
  });

  const existingSw = await navigator.serviceWorker.getRegistration();

  return navigator.serviceWorker
    .register(options?.path ?? "/service-worker.js", { type: "module" })
    .then(async (sw) => {
      sw.active?.postMessage({
        type: "debug",
        debug: debugging,
      });

      if (!existingSw?.active) {
        // bump the sw cache once
        bumpServiceWorkerCache(sw.installing);
        queueMicrotask(() => location.reload());
        return sw.active!;
      }

      console.log(
        "service worker alive, loading %c patchwork system ",
        "background: #fff8f0; border: 1px solid; border-radius: 4px"
      );
    });
}
