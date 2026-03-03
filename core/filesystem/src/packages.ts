import { type AutomergeUrl } from "@automerge/automerge-repo";
import { resolve } from "resolve.exports";
import debug from "debug";
import { automergeUrlToServiceWorkerUrl } from "./handoff.js";
const log = debug("patchwork:filesystem");

export async function importModuleFromFolderDocUrl(folderDocUrl: AutomergeUrl) {
  console.log(`[packages] importModuleFromFolderDocUrl: ${folderDocUrl}`);
  const entryPointUrl = await packageEntryPointUrl(folderDocUrl);
  if (!entryPointUrl) {
    console.error(`[packages] No entry point found for ${folderDocUrl}`);
    throw new Error("No entry point found in package.json");
  }

  console.log(`[packages] importing entry point: ${entryPointUrl}`);

  return import(/* @vite-ignore */ entryPointUrl);
}

async function packageJsonContentsFromFolderDocUrl(
  folderDocUrl: AutomergeUrl
): Promise<Record<string, any> | undefined> {
  const packageJSONPath = new URL(
    "package.json",
    new URL(
      automergeUrlToServiceWorkerUrl(folderDocUrl),
      window.location.origin
    )
  ).href;

  console.log(`[packages] fetching package.json: ${packageJSONPath}`);
  const response = await fetch(packageJSONPath);
  if (!response.ok) {
    console.error(
      `[packages] package.json fetch failed: ${response.status} ${response.statusText} for ${packageJSONPath}`
    );
    return undefined;
  }

  const json = await response.json();
  console.log(
    `[packages] package.json loaded for ${folderDocUrl}:`,
    json.name || "(no name)",
    json.main || json.exports || "(no entry)"
  );
  return json;
}

function packageEntryPointFromPackageJson(
  pkgJson: Record<string, any>
): string {
  try {
    const resolved = resolve(pkgJson, ".", {
      conditions: ["import", "patchwork"],
    });
    if (resolved) return resolved[0];
  } catch {
    // ignore, fallback to main
  }

  // 2) fallback to main
  if (typeof pkgJson.main !== "string") {
    throw new Error("No valid 'exports' or 'main' in package.json");
  }
  return pkgJson.main;
}

async function packageEntryPointUrl(folderDocUrl: AutomergeUrl) {
  const pkgJson = await packageJsonContentsFromFolderDocUrl(folderDocUrl);
  if (!pkgJson) return undefined;

  const entryPoint = packageEntryPointFromPackageJson(pkgJson);
  if (!entryPoint) return undefined;

  // Build the final URL via the URL constructor
  const base = new URL(
    automergeUrlToServiceWorkerUrl(folderDocUrl),
    window.location.origin
  );

  const entry = new URL(entryPoint, base);

  return entry.href;
}
