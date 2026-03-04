/// <reference types="service-worker-types" />

import type { HandoffResponse, HandoffResponseMessage } from "./types.js";

let cachename = "default";
let debugging = true;

function log(...args: any[]) {
  if (!debugging) return;
  console.log.call(
    console,
    `%cpatchwork:serviceworker%c\n`,
    `color: #00ffcc; font-weight: bold`,
    "color: inherit",
    ...args
  );
}

function warn(...args: any[]) {
  console.warn.call(
    console,
    `%cpatchwork:serviceworker%c`,
    `color: #ffcc00; font-weight: bold`,
    "color: inherit",
    ...args
  );
}

function error(...args: any[]) {
  console.error.call(
    console,
    `%cpatchwork:serviceworker%c`,
    `color: #ff3333; font-weight: bold`,
    "color: inherit",
    ...args
  );
}

function describeBody(body: unknown): string {
  if (body == null) return "null";
  if (body instanceof Uint8Array) return `Uint8Array(${body.byteLength} bytes)`;
  if (typeof body === "string")
    return `string(${body.length} chars, ${body.slice(0, 80)}${body.length > 80 ? "…" : ""})`;
  return `unknown(${typeof body})`;
}

self.addEventListener("install", () => self.skipWaiting());

async function clearOldCaches() {
  const cacheWhitelist = [cachename];
  const cacheNames = await caches.keys();
  const deletePromises = cacheNames.map((cacheName) => {
    if (!cacheWhitelist.includes(cacheName)) {
      return caches.delete(cacheName);
    }
  });
  await Promise.all(deletePromises);
}

self.addEventListener("activate", async () => {
  log("activate event — clearing old caches and claiming clients");
  await clearOldCaches();
  clients.claim();
  log("activate complete — clients claimed");
});

// a map of response promises by their id
const responseResolvers = new Map<
  number,
  PromiseWithResolvers<HandoffResponse>
>();

function accept(message: HandoffResponseMessage) {
  const responseItem = responseResolvers.get(message.id);
  if (!responseItem) {
    return warn(
      `no response resolver for id ${message.id} — got response for unknown/timed-out request`
    );
  }
  log(
    `response received for req #${message.id}:`,
    message.response
      ? `status=${message.response.status ?? 200}, body=${describeBody(message.response.body)}, headers=${JSON.stringify(message.response.headers ?? {})}`
      : "NO RESPONSE BODY (handler returned void)"
  );
  return responseItem.resolve(message.response);
}

const bc = new BroadcastChannel("@patchwork/handoff");

bc.addEventListener("message", (event) => {
  if (event.data.type == "response") {
    log(`broadcast channel response for req #${event.data.id}`);
    accept(event.data);
  }
});

// when we receive a `response` req, we resolve the promise with that id
self.addEventListener("message", async (event) => {
  if (event.data.type == "response") {
    log(`postMessage response for req #${event.data.id}`);
    accept(event.data);
  } else if (event.data.type == "port") {
    log("received messagechannel port");
    const [port] = event.ports;
    port.addEventListener("message", (event) => {
      if (event.data.type == "response") {
        log(`port response for req #${event.data.id}`);
        accept(event.data);
      }
    });
  } else if (event.data.type == "cachename") {
    const nextCachename = event.data.cachename;
    if (cachename == nextCachename) {
      log(`cachename unchanged: ${cachename}`);
      return;
    }
    log(`cachename changing: ${cachename} → ${nextCachename}`);
    caches.delete(cachename);
    cachename = nextCachename;
  } else if (event.data.type == "debug") {
    debugging = event.data.debug;
    log("debug mode set to", debugging);
  } else {
    warn("unknown message type:", event.data.type, event.data);
  }
});

/** Extract a header value from the handoff response headers (record or tuple array). */
function extractHeader(
  headers: HandoffResponse["headers"],
  name: string
): string | undefined {
  if (!headers) return undefined;
  if (Array.isArray(headers)) {
    return headers.find(([k]) => k.toLowerCase() === name)?.[1];
  }
  return (headers as Record<string, string>)[name];
}

/**
 * Send a handoff request to the main-thread handler and await the response.
 *
 * This posts a message to the client, sets up a response resolver with a
 * timeout, and returns the HandoffResponse (or undefined if the handler
 * returned nothing).
 */
async function requestHandoff(
  client: Client,
  reqid: number,
  handoffURL: URL,
  originalRequest: Request,
  fetchEvent: FetchEvent
): Promise<HandoffResponse | undefined> {
  const resolvers = Promise.withResolvers<HandoffResponse>();
  responseResolvers.set(reqid, resolvers);

  const message = {
    id: reqid,
    type: "request",
    cache: cachename,
    request: {
      url: handoffURL.href,
      headers: Object.fromEntries(originalRequest.headers.entries()),
      method: originalRequest.method,
      destination: originalRequest.destination,
      referrer: originalRequest.referrer,
    },
  };

  log(
    `fetch #${reqid}: sending handoff request to client ${client.id} (${client.type}):`,
    handoffURL.href,
    `destination=${originalRequest.destination || "(empty)"}`,
    `pendingRequests=${responseResolvers.size}`
  );

  client.postMessage(message);
  fetchEvent.waitUntil(resolvers.promise);

  const timeout = 30_000;
  const timer = setTimeout(() => {
    error(
      `fetch #${reqid}: TIMEOUT after ${timeout}ms.`,
      `url=${handoffURL.href}`,
      `clientId=${fetchEvent.clientId}`,
      `pendingRequests=${responseResolvers.size}`,
      `— the main thread never responded to this handoff request`
    );
    responseResolvers.delete(reqid);
    resolvers.reject(
      new Error(
        `[SW] timeout after ${timeout}ms waiting for handoff response. ` +
          `url=${handoffURL.href}, clientId=${fetchEvent.clientId}`
      )
    );
  }, timeout);

  const handoffResponse = await resolvers.promise;
  clearTimeout(timer);
  responseResolvers.delete(reqid);
  return handoffResponse;
}

// request ids are kept in a counter
let reqcount = 0;
self.addEventListener("fetch", (fetchEvent: FetchEvent) => {
  const request = fetchEvent.request;

  let url: URL;
  try {
    url = new URL(fetchEvent.request.url);
  } catch (e) {
    error(
      `FATAL: could not parse fetch event URL.`,
      `raw url: ${JSON.stringify(fetchEvent.request.url)}`,
      `destination: ${request.destination}`,
      `referrer: ${request.referrer}`,
      `error: ${e}`
    );
    return;
  }

  log(
    `fetch event: ${request.method} ${url.pathname}${url.search}`,
    `destination=${request.destination || "(empty)"}`,
    `referrer=${request.referrer || "(none)"}`,
    `clientId=${fetchEvent.clientId || "(none)"}`
  );

  if (request.method !== "GET") {
    log(`non-GET request (${request.method}), passing through: ${url.href}`);
    return fetchEvent.respondWith(fetch(request));
  }

  let handoffURL: URL | undefined;

  const isSameOrigin =
    url.hostname == self.location.hostname &&
    url.port == self.location.port &&
    url.protocol == self.location.protocol;

  if (isSameOrigin) {
    const rawPath = url.pathname.slice(1);

    if (!rawPath) {
      // Root path "/" — this is the index page, not a handoff
      log(`fetch: root path, passing through to network`);
    } else {
      const decoded = decodeURIComponent(rawPath);
      try {
        handoffURL = new URL(decoded);
        log(
          `fetch #${reqcount}: handoff URL parsed: ${handoffURL.href}`,
          `protocol=${handoffURL.protocol}`,
          `(from pathname: /${rawPath})`
        );
      } catch (e) {
        // Not a handoff URL — this is normal for static assets.
        // Only log if it looks like it was *supposed* to be an automerge URL.
        if (
          decoded.startsWith("automerge:") ||
          rawPath.startsWith("automerge")
        ) {
          warn(
            `fetch: looks like an automerge URL but failed to parse as URL.`,
            `rawPath=${JSON.stringify(rawPath)}`,
            `decoded=${JSON.stringify(decoded)}`,
            `error=${e}`
          );
        }
      }
    }
  }

  fetchEvent.respondWith(
    (async () => {
      const cache = await caches.open(cachename);
      const match = await cache.match(request);

      try {
        if (handoffURL) {
          const reqid = reqcount++;

          // cache-first strategy for handoff requests
          if (match) {
            log(
              `fetch #${reqid}: cache HIT for ${handoffURL.href}`,
              `cache=${cachename}`
            );
            return match;
          }

          log(
            `fetch #${reqid}: cache MISS for ${handoffURL.href}`,
            `— requesting from main thread`
          );

          const client = await self.clients.get(fetchEvent.clientId);

          if (!client) {
            const allClients = await self.clients.matchAll();
            error(
              `fetch #${reqid}: NO CLIENT found.`,
              `clientId=${fetchEvent.clientId}`,
              `totalClients=${allClients.length}`,
              `clientIds=[${allClients.map((c) => `${c.id}(${c.type})`).join(", ")}]`,
              `url=${handoffURL.href}`,
              `referrer=${request.referrer}`,
              `destination=${request.destination}`
            );
            return new Response(
              `[SW] no client found for ${fetchEvent.clientId}`,
              { status: 503 }
            );
          }

          // Follow redirects internally — browsers don't follow redirects
          // from synthesized SW responses. We re-issue the handoff request
          // to the main thread with the redirected URL instead of calling
          // fetch() (which would bypass the SW and hit the network).
          const MAX_REDIRECTS = 5;
          let currentHandoffURL = handoffURL;

          for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt++) {
            const handoffResponse = await requestHandoff(
              client,
              reqid,
              currentHandoffURL,
              request,
              fetchEvent
            );

            if (!handoffResponse) {
              error(
                `fetch #${reqid}: handler returned NOTHING (undefined/null).`,
                `url=${currentHandoffURL.href}`,
                `clientId=${fetchEvent.clientId}`,
                `attempt=${attempt}`,
                `— the main-thread handler resolved but with no response body`
              );
              return new Response(
                `[SW] handler returned nothing for ${currentHandoffURL.href}`,
                { status: 418 }
              );
            }

            const status = handoffResponse.status ?? 200;
            const shouldCache = handoffResponse.cache !== false;
            log(
              `fetch #${reqid}: got handoff response.`,
              `status=${status}`,
              `body=${describeBody(handoffResponse.body)}`,
              `cache=${shouldCache}`,
              `headers=${JSON.stringify(handoffResponse.headers ?? {})}`,
              `attempt=${attempt}`
            );

            // Handle redirects by re-issuing to the main-thread handler
            if (status >= 300 && status < 400) {
              const location = extractHeader(
                handoffResponse.headers,
                "location"
              );

              if (!location) {
                warn(
                  `fetch #${reqid}: redirect ${status} but no location header!`,
                  `url=${currentHandoffURL.href}`
                );
                break;
              }

              if (attempt === MAX_REDIRECTS) {
                error(
                  `fetch #${reqid}: too many redirects (>${MAX_REDIRECTS}).`,
                  `url=${currentHandoffURL.href}`,
                  `location=${location}`
                );
                return new Response(
                  `[SW] too many redirects for ${handoffURL.href}`,
                  { status: 508 }
                );
              }

              // Parse the redirect location into a new handoff URL.
              // The location is a same-origin path like
              //   /<encoded automerge URL with #heads>/<path>
              // We need to decode it the same way the fetch handler does.
              const redirectPath = location.startsWith("/")
                ? location.slice(1)
                : location;
              const decoded = decodeURIComponent(redirectPath);

              try {
                currentHandoffURL = new URL(decoded);
              } catch {
                // Not a valid URL scheme — try as relative to request origin
                currentHandoffURL = new URL(location, request.url);
              }

              log(
                `fetch #${reqid}: following redirect internally ${status} → ${currentHandoffURL.href}`,
                `original=${handoffURL.href}`,
                `attempt=${attempt}`
              );
              continue;
            }

            if (status >= 400) {
              warn(
                `fetch #${reqid}: error status ${status} from handler.`,
                `url=${currentHandoffURL.href}`,
                `body=${describeBody(handoffResponse.body)}`
              );
            }

            const response = new Response(handoffResponse.body, {
              status,
              headers: handoffResponse.headers,
            });

            if (!shouldCache) {
              log(`fetch #${reqid}: caching DISABLED for ${currentHandoffURL}`);
            } else {
              log(`fetch #${reqid}: caching response for ${currentHandoffURL}`);
              await cache.put(request, response.clone());
            }

            return response;
          }

          // Fell through the redirect loop without returning — shouldn't happen
          return new Response(
            `[SW] unexpected redirect loop exit for ${handoffURL.href}`,
            { status: 508 }
          );
        } else {
          // network first strategy for external requests
          try {
            const response = await fetch(request);
            if (response) {
              if (response.ok && response.url.match(/^https?\:/)) {
                await cache.put(request, response.clone());
              }
              return response;
            }
          } catch (networkError) {
            // Network fetch failed — fall through to stale cache
            log(
              `fetch: network error for ${url.pathname}: ${networkError instanceof Error ? networkError.message : networkError}`
            );
          }
          if (match) {
            log(`fetch: serving stale cached response for ${url.pathname}`);
            return match;
          }
          warn(
            `fetch: network failed and no cache for ${url.pathname}.`,
            `href=${url.href}`
          );
          return new Response(
            `[SW] could not fetch and no stale cache for ${url.pathname}`,
            { status: 503 }
          );
        }
      } catch (outerError) {
        const errorMsg =
          outerError instanceof Error ? outerError.message : String(outerError);
        const errorStack = outerError instanceof Error ? outerError.stack : "";
        error(
          `fetch: UNCAUGHT ERROR.`,
          `url=${url.href}`,
          `handoffURL=${handoffURL?.href ?? "(none)"}`,
          `clientId=${fetchEvent.clientId}`,
          `destination=${request.destination}`,
          `referrer=${request.referrer}`,
          `error=${errorMsg}`,
          `stack=${errorStack}`
        );
        if (match) {
          log(`serving stale cached response after error for ${url.href}`);
          return match;
        }
        return new Response(
          `[SW] uncaught error: ${errorMsg}\n\nurl: ${url.href}\nhandoff: ${handoffURL?.href ?? "none"}`,
          { status: 555 }
        );
      }
    })()
  );
});
