/// <reference types="service-worker-types" />

const cachekey = import.meta.__CACHE_VERSION__ || "1";

self.addEventListener("install", async () => {
  await self.skipWaiting();
});

// a map of response promises by their id
/** @type {Map<number, PromiseWithResolvers<any>>} */
const responseResolvers = new Map();

// when we receive a `response` req, we resolve the promise with that id
self.addEventListener("message", async (messageEvent) => {
  if (messageEvent.data.type == "response") {
    const responseItem = responseResolvers.get(messageEvent.data.id);
    if (!responseItem) {
      return console.warn(
        `No read response found for id ${messageEvent.data.id}`
      );
    }
    if (messageEvent.data.error) {
      return responseItem.reject(new Error(messageEvent.data.error));
    }
    return responseItem.resolve(messageEvent.data);
  }
});

// request ids are kept in a counter
let reqcount = 0;
self.addEventListener(
  "fetch",
  /** @param {FetchEvent} fetchEvent */
  async (fetchEvent) => {
    const request = fetchEvent.request;
    if (request.method !== "GET") return fetchEvent.respondWith(fetch(request));
    const url = new URL(fetchEvent.request.url);
    /** @type {URL|undefined} */
    let importURL;

    if (
      url.hostname == self.location.hostname &&
      url.port == self.location.port &&
      url.protocol == self.location.protocol
    ) {
      try {
        // trap any request like /url e.g. /automerge:whatever or /http://something
        // URI encoded so we can include hashes etc
        importURL = new URL(decodeURIComponent(url.pathname.slice(1)));
      } catch {}
    }

    fetchEvent.respondWith(
      (async () => {
        const cache = await caches.open(cachekey);
        const match = await cache.match(request);
        if (match) return match;

        try {
          if (importURL) {
            const client = await self.clients.get(fetchEvent.clientId);
            // set up a request id
            const reqid = reqcount++;
            // create a place for the response event handler to put the response
            const resolvers = Promise.withResolvers();
            responseResolvers.set(reqid, resolvers);

            // i don't think this can happen
            if (!client) {
              throw new Error(
                `the client has gone missing!!! ${fetchEvent.clientId}. i have NO IDEA what to do`
              );
            }

            // send request event to main thread to ask them how to handle it
            client.postMessage({
              id: reqid,
              type: "request",
              url: importURL.href,
              headers: Object.fromEntries(request.headers.entries()),
              method: request.method,
              destination: request.destination,
              referrer: request.referrer,
            });

            // this'll finish when the main thread gets back to us
            fetchEvent.waitUntil(resolvers.promise);

            const responsish = await resolvers.promise;

            // great! we have a response
            const response = new Response(responsish.body, {
              status: responsish.status,
              headers: new Headers(responsish.headers),
            });

            cache.put(fetchEvent.request, response.clone());
            return response;
          } else {
            // otherwise, cache and return everything that's keepin' it 200
            return fetch(request).then(async (response) => {
              if (!response.ok) {
                const cachedResponse = await cache.match(fetchEvent.request);
                if (cachedResponse) {
                  return cachedResponse;
                }
              }
              cache.put(fetchEvent.request, response.clone());
              return response;
            });
          }
        } catch {
          // if something fucked up happens, serve a stale thing if there is one
          // probably can do better error messaging here based on what was caught
          return cache.match(fetchEvent.request).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;
            return new Response("Not found", {
              status: 404,
              statusText: "Not Found",
            });
          });
        }
      })()
    );
  }
);
