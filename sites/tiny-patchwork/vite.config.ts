import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";
import patchwork from "@inkandswitch/patchwork-bootloader/vite";
import tailwindcss from "@tailwindcss/vite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [
    tailwindcss(),
    wasm(),
    patchwork({
      importmap: {
        imports: {
          DEV: "data:text/javascript,export%20const%20DEV%20=%20true;",
        },
      },
    }),
  ],
  worker: {
    format: "es",
    plugins: () => [wasm()],
  },
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  preview: {
    port: process.env.PORT ? +process.env.PORT : 5173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  resolve: {
    alias: {
      // Use the web target (base64-inlined Wasm with initSync) instead of the
      // bundler target. Rollup silently drops the bundler target's `.wasm`
      // import, leaving the Wasm binding uninitialized.
      "@automerge/automerge-subduction": resolve(
        dirname(
          fileURLToPath(import.meta.resolve("@automerge/automerge-subduction"))
        ),
        "web.js"
      ),
    },
  },
  optimizeDeps: {
    // Prevent Vite from pre-bundling automerge-subduction (which ignores the
    // resolve alias and picks the bundler target whose .wasm import gets dropped).
    exclude: ["@automerge/automerge-subduction"],
  },
  build: {
    target: "firefox137",
    minify: false,
    sourcemap: true,
  },
});
