import type { AutomergeUrl } from "@automerge/automerge-repo/slim";

export type HasPatchworkMetadata<Type extends string = string> = {
  "@patchwork": {
    type: Type;
    suggestedImportUrl?: string;
    /**
     * The exact version of the package this document was created with, pinned
     * to heads. Unlike `suggestedImportUrl` (which is heads-free, so reopening
     * a document picks up the latest tool), this records the precise tool
     * version at creation time.
     */
    createdWith?: string;
    copies?: AutomergeUrl[];
    copyOf?: AutomergeUrl;
    history?: AutomergeUrl;
  };
};

export function getType(doc: Partial<HasPatchworkMetadata>) {
  return doc["@patchwork"]?.type;
}

export function getSuggestedImportUrl(doc: Partial<HasPatchworkMetadata>) {
  return doc["@patchwork"]?.suggestedImportUrl;
}

export function getCreatedWith(doc: Partial<HasPatchworkMetadata>) {
  return doc["@patchwork"]?.createdWith;
}

export function getCopies(doc: Partial<HasPatchworkMetadata>) {
  return doc["@patchwork"]?.copies || [];
}

export function getCopyOf(doc: Partial<HasPatchworkMetadata>) {
  return doc["@patchwork"]?.copyOf;
}
