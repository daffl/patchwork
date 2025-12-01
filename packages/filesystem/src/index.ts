import { isValidAutomergeUrl, type DocHandle } from "@automerge/automerge-repo";
import type { FileEntry, FolderDoc } from "./types.js";

export * from "./metadata.js";
export * from "./module-watcher.js";
export * from "./packages.js";
export * from "./sw.js";
export type * from "./types.js";

export async function findFileHandleInFolderHandle(
  folder: DocHandle<FolderDoc>,
  parts: string[]
) {
  if (!parts.length) {
    return folder;
  }

  const partsLength = parts.length;
  for (const [index, part] of parts.entries()) {
    const f = folder.doc();
    console.log({ f });
    const target = f.docs.find((link) => link.name == part);
    if (!isValidAutomergeUrl(target?.url)) {
      throw new Error(
        `couldn't find ${part} in ${f.title} (resolving ${parts.join("/")} in ${folder.url})`
      );
    }
    const fileHandle = await repo.find<FileEntry>(target.url);
    if (index == partsLength - 1) {
      return fileHandle as DocHandle<FileEntry>;
    } else {
      folder = fileHandle as unknown as DocHandle<FolderDoc>;
    }
  }
}
