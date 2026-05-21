import { serviceworker } from "../src/vite/service-worker-plugin.js";
import {
  APP_CSP,
  ISOLATED_APP_PATH,
  ISOLATED_SHUTTLE_PATH,
  SHUTTLE_CSP,
} from "../src/isolation/isolated-bootstrap-html.js";
import { createIsolatedRequestHandler } from "../../../scripts/dev-isolated-server.ts";

describe("isolated bootloader assets", () => {
  it("emits shuttle.html and app.html instead of isolated.html", async () => {
    const emitted: Array<{ fileName?: string }> = [];
    const plugin = serviceworker();

    await plugin.buildStart!.call({
      resolve: vi.fn(async (id: string) => ({ id })),
      emitFile: vi.fn((file: { fileName?: string }) => {
        emitted.push(file);
      }),
    } as any);

    const fileNames = emitted.map((file) => file.fileName);
    expect(fileNames).toContain("shuttle.html");
    expect(fileNames).toContain("app.html");
    expect(fileNames).not.toContain("isolated.html");
  });
});

describe("isolated dev server", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const href = String(url);
        if (href.endsWith("/packages/example.js")) {
          return new Response("export const proxied = true;", {
            status: 200,
            headers: { "content-type": "application/javascript" },
          });
        }

        if (href.endsWith("/isolated-boot.js")) {
          return new Response("export const boot = true;", {
            status: 200,
            headers: { "content-type": "application/javascript" },
          });
        }

        return new Response("missing", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function request(path: string) {
    const handler = createIsolatedRequestHandler({
      hostOrigin: "http://host.test",
      assets: {
        shuttleHtml: "<html>shuttle</html>",
        appHtml: "<html>app</html>",
        swCode: "self.addEventListener('fetch', () => {});",
        swResolveCode: "export const swResolve = true;",
      },
    });
    const response = {
      statusCode: 0,
      headers: {} as Record<string, string>,
      body: "",
      writeHead(statusCode: number, headers: Record<string, string>) {
        this.statusCode = statusCode;
        this.headers = headers;
      },
      end(chunk?: string | Buffer) {
        this.body = chunk?.toString() ?? "";
      },
    };

    await handler(
      { url: path, headers: { host: "isolated-raw.patchwork.example.com" } } as any,
      response
    );

    return response;
  }

  it("serves shuttle and app pages with CSP headers", async () => {
    const shuttle = await request(ISOLATED_SHUTTLE_PATH);
    expect(shuttle.statusCode).toBe(200);
    expect(shuttle.headers["Content-Security-Policy"]).toBe(SHUTTLE_CSP);

    const app = await request(ISOLATED_APP_PATH);
    expect(app.statusCode).toBe(200);
    expect(app.headers["Content-Security-Policy"]).toBe(APP_CSP);
  });

  it("returns 404 for root, isolated.html, and unknown paths", async () => {
    for (const path of ["/", "/isolated.html", "/nope.txt"]) {
      const response = await request(path);
      expect(response.statusCode).toBe(404);
    }
  });

  it("proxies sterile asset paths back to the host origin", async () => {
    const proxiedPackage = await request("/packages/example.js");
    expect(proxiedPackage.statusCode).toBe(200);
    expect(proxiedPackage.body).toContain("proxied = true");

    const proxiedBoot = await request("/isolated-boot.js");
    expect(proxiedBoot.statusCode).toBe(200);
    expect(proxiedBoot.body).toContain("boot = true");
  });
});
