import { defineConfig, type Plugin } from "vite";
import wasm from "vite-plugin-wasm";
import patchwork from "@inkandswitch/patchwork-bootloader/vite";
import tailwindcss from "@tailwindcss/vite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Custom importmap plugin that extends the bootloader's externals with react
 * and other CJS packages. Tools loaded via the service worker expect these
 * to be available as bare specifiers resolved by the importmap.
 *
 * CJS packages (react, react-dom) need explicit named re-exports because
 * Rollup's CJS-to-ESM conversion only produces a default export.
 */
function customImportmap(): Plugin {
  const externals = [
    "@automerge/automerge",
    "@automerge/automerge/slim",
    "@automerge/automerge-repo",
    "@automerge/automerge-repo/slim",
    "@automerge/automerge-repo-keyhive",
    "@keyhive/keyhive",
    "@keyhive/keyhive/slim",
    "@inkandswitch/patchwork-bootloader",
    "@inkandswitch/patchwork-elements",
    "@inkandswitch/patchwork-filesystem",
    "@inkandswitch/patchwork-plugins",
    "@codemirror/state",
    "@codemirror/view",
    "@codemirror/language",
    "react",
    "react-dom",
    "react-dom/client",
    "react/jsx-runtime",
    "solid-js",
    "solid-js/html",
    "solid-js/web",
    "solid-js/h",
    "solid-js/store",
    "solid-js/jsx-runtime",
  ];

  const cjsNamedReexports: Record<string, string[]> = {
    "packages/react.js": [
      "Children",
      "Component",
      "Fragment",
      "Profiler",
      "PureComponent",
      "StrictMode",
      "Suspense",
      "cloneElement",
      "createContext",
      "createElement",
      "createFactory",
      "createRef",
      "forwardRef",
      "isValidElement",
      "lazy",
      "memo",
      "startTransition",
      "useCallback",
      "useContext",
      "useDebugValue",
      "useDeferredValue",
      "useEffect",
      "useId",
      "useImperativeHandle",
      "useInsertionEffect",
      "useLayoutEffect",
      "useMemo",
      "useReducer",
      "useRef",
      "useState",
      "useSyncExternalStore",
      "useTransition",
      "version",
    ],
    "packages/react-dom.js": [
      "createPortal",
      "createRoot",
      "findDOMNode",
      "flushSync",
      "hydrate",
      "hydrateRoot",
      "render",
      "unmountComponentAtNode",
      "unstable_batchedUpdates",
      "version",
    ],
    "packages/react-dom/client.js": ["createRoot", "hydrateRoot"],
    "packages/react/jsx-runtime.js": ["Fragment", "jsx", "jsxs"],
  };

  const builtins = externals.reduce(
    (acc, name) => ((acc[name] = `/packages/${name}.js`), acc),
    {} as Record<string, string>
  );

  const importmap = {
    imports: {
      ...builtins,
      DEV: "data:text/javascript,export%20const%20DEV%20=%20true;",
    },
  };

  return {
    name: "custom-importmap",
    async buildStart() {
      for (const [id, fileName] of Object.entries(builtins)) {
        this.emitFile({
          type: "chunk",
          fileName: fileName.slice(1),
          id,
          preserveSignature: "strict",
        });
      }
    },
    resolveId(id) {
      if (id in importmap.imports && !(id in builtins)) {
        return { id: importmap.imports[id], external: true };
      }
    },
    generateBundle(_options, bundle) {
      for (const [fileName, names] of Object.entries(cjsNamedReexports)) {
        const chunk = bundle[fileName];
        if (!chunk || chunk.type !== "chunk") continue;

        const defaultExportMatch = chunk.code.match(
          /export\s*\{\s*(\w+)\s+as\s+default\s*\}/
        );
        if (!defaultExportMatch) continue;

        const defaultVar = defaultExportMatch[1];
        const namedExports = names.map((n) => `  ${n}`).join(",\n");
        const destructure = `const {\n${namedExports}\n} = ${defaultVar};\n`;
        const exportBlock = `export {\n  ${defaultVar} as default,\n${namedExports}\n};\n`;

        chunk.code = chunk.code.replace(
          /export\s*\{\s*\w+\s+as\s+default\s*\};?/,
          destructure + exportBlock
        );
      }
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return {
          html,
          tags: [
            {
              tag: "script",
              attrs: { type: "importmap" },
              children: JSON.stringify(importmap, null, 2),
            },
          ],
        };
      },
    },
  };
}

// Service worker plugin — emits the bootloader's service-worker as a top-level chunk
function serviceworker(): Plugin {
  return {
    name: "@patchwork/service-worker",
    async buildStart() {
      const resolved = await this.resolve(
        "@inkandswitch/patchwork-bootloader/service-worker"
      );
      if (resolved) {
        this.emitFile({
          type: "chunk",
          id: resolved.id,
          fileName: "service-worker.js",
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), wasm(), customImportmap(), serviceworker()],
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
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  resolve: {
    alias: {
      // Use the web target (base64-inlined Wasm with initSync) instead of the
      // bundler target. The bundler target's `.wasm` import is silently dropped
      // by Rollup, leaving the wasm binding uninitialized.
      "@automerge/automerge-subduction": resolve(
        dirname(
          fileURLToPath(import.meta.resolve("@automerge/automerge-subduction"))
        ),
        "web.js"
      ),
    },
  },
  build: {
    target: "firefox137",
    minify: false,
    sourcemap: true,
  },
});
