const Comlink = await import("comlink");
const { createSystem, createVirtualTypeScriptEnvironment } =
  await import("@typescript/vfs");
const ts = await import("typescript").then((m) => m.default);
const { createWorker } = await import("@valtown/codemirror-ts/worker");
const libmap = await import("./libmap/_map.ts").then((m) => m.default);

const compilerOptions = {
  target: ts.ScriptTarget.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  allowImportingTsExtensions: true,
  lib: ["esnext", "tenfold"],
  module: ts.ModuleKind.ESNext,
  allowJs: true,
  checkJs: true,
  noEmit: true,
  composite: true,
  strict: false,
  noImplicitAny: false,
  isolatedModules: true,
} as ts.CompilerOptions;

const vfs = (async function () {
  const system = createSystem(libmap);

  const vfs = createVirtualTypeScriptEnvironment(
    system,
    [],
    ts,
    compilerOptions
  );
  return vfs;
})();

const codemirrorTsWorker = createWorker({ env: vfs });

Comlink.expose(codemirrorTsWorker);
