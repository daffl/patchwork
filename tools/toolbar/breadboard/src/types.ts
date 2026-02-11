import type { AutomergeUrl, DocHandle, Repo } from "@automerge/automerge-repo";

/** Minimal interface for a patchwork-view element discovered in the DOM */
export interface PatchworkViewElement extends HTMLElement {
  repo: Repo;
  docUrl?: AutomergeUrl;
  toolId?: string;
}

/** A patchwork-view element discovered via DOM query */
export interface DiscoveredView {
  element: PatchworkViewElement;
  toolId: string | null;
  docUrl: string | null;
  rect: DOMRect;
  parent: HTMLElement | null;
  /** How many ancestor patchwork-view elements exist above this one */
  depth: number;
}

/** Map from tool ID to the config field name that references it */
export type ConfigMap = Map<string, string>;

/** Stored original inline styles, keyed by CSS property name */
export type StyleOriginals = Map<HTMLElement, Record<string, string>>;
