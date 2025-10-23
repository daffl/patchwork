import type { Plugin, ResolvedBuildOptions } from "vite";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";

export function serviceworker(): Plugin {
  const cacheVersion = `"cache-${new Date().toISOString()}"`;
  const serviceWorkerModuleId = "service-worker.js";
  const serviceWorkerSource = resolve(
    import.meta.dirname,
    "../template/service-worker.js"
  );
  const serviceWorkerCode = readFileSync(serviceWorkerSource, "utf-8").replace(
    "import.meta.__CACHE_VERSION__",
    cacheVersion
  );

  let viteBuildInfo: ResolvedBuildOptions;

  return {
    name: "@patchwork/vite",
    resolveId(id) {
      if (id == `/${serviceWorkerModuleId}` || id == serviceWorkerModuleId) {
        return serviceWorkerModuleId;
      }
    },
    async load(id) {
      if (id == serviceWorkerModuleId) {
        return serviceWorkerCode;
      }
    },
    configResolved(config) {
      viteBuildInfo = config.build;
    },
    closeBundle: {
      sequential: true,
      async handler(error) {
        if (error) {
          throw error;
        }
        await writeFile(
          resolve(viteBuildInfo.outDir, "service-worker.js"),
          serviceWorkerCode
        );
      },
    },
  };
}
