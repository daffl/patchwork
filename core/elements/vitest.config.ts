import { defineConfig, type Plugin } from "vitest/config";
import solidPlugin from "vite-plugin-solid";

// vite-plugin-solid auto-injects @testing-library/jest-dom into setupFiles
// when it can resolve it from the plugin's own node_modules context, even if
// it's not available to the project. Strip that out.
function withoutJestDomSetup(plugin: Plugin): Plugin {
  const originalConfig =
    typeof plugin.config === "function" ? plugin.config : undefined;
  if (originalConfig) {
    plugin.config = async function (config, env) {
      const result = await originalConfig.call(this, config, env);
      if (result?.test?.setupFiles) {
        result.test.setupFiles = result.test.setupFiles.filter(
          (f: string) => !/jest-dom/.test(f)
        );
      }
      return result;
    };
  }
  return plugin;
}

export default defineConfig({
  plugins: [withoutJestDomSetup(solidPlugin())],
  test: { environment: "jsdom" },
});
