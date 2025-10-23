export type HandoffRequest = {
  url: string;
  headers: Record<string, string>;
  method: string;
  destination: RequestDestination;
  referrer: string;
};

export type HandoffResponse = {
  body: string | Uint8Array;
  status?: number;
  headers?: Record<string, string>;
};

type HandoffRequestMessage = HandoffRequest & {
  id: string;
  type: "request";
};

type HandoffResponseMessage = HandoffResponse & {
  id: string;
  type: "response";
};

export type HandoffHandler = (
  href: string,
  request: HandoffRequest
) => Promise<HandoffResponse | undefined>;

export default async function setupServiceWorker(handler: HandoffHandler) {
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    console.log(
      "%cNew service worker activated, reloading",
      "color: pink; font-weight: bold"
    );
    location.reload();
  });

  navigator.serviceWorker.addEventListener("message", async (event) => {
    if (event.data.type == "request") {
      const requestish: HandoffRequestMessage = event.data;

      if (!event.source) {
        throw new TypeError("can't operate without a source");
      }

      try {
        const responsish = await handler(requestish.url, requestish);
        if (!responsish) {
          event.source.postMessage({
            id: event.data.id,
            type: "response",
            body: "no response",
            status: 404,
          } satisfies HandoffResponseMessage);
          return;
        }
        event.source.postMessage(
          {
            id: event.data.id,
            type: "response",
            body: responsish.body,
            status: responsish.status ?? 200,
            headers: responsish.headers ?? {},
          } satisfies HandoffResponseMessage,
          {
            transfer:
              typeof responsish.body == "string"
                ? []
                : [responsish.body?.buffer],
          }
        );
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        event.source.postMessage({
          type: "response",
          id: event.data.id,
          body: [error.message, cause, error.stack].join("\n"),
          status: 500,
        });
      }
    }
  });

  const existingSw = await navigator.serviceWorker.getRegistration();
  return navigator.serviceWorker
    .register("/service-worker.js")
    .then(async (sw) => {
      if (!existingSw?.active) {
        location.reload();
        return sw.active!;
      }
      console.log(
        "Service worker registered, loading %cPatchwork.%cSystem!",
        "font-weight: bold; color: #3c9;",
        "font-weight: bold; color: #000;"
      );
      return sw.active!;
    });
}
