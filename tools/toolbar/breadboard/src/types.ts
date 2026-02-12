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

/** Where a label card should be positioned relative to the frame */
export type Region = "left" | "right" | "top" | "bottom";

/** Information about a config slot in the account document */
export interface SlotInfo {
  /** The config field name, e.g. "accountSidebarToolId" */
  fieldName: string;
  /** Whether this slot holds a single tool ID or an array of them */
  kind: "single" | "array";
  /** Which viewport region to place the label card in */
  region: Region;
  /** The current value(s) assigned to this slot */
  currentValue: string | string[];
}

/** Map from tool ID to its slot info (enriched config data) */
export type EnrichedConfigMap = Map<string, SlotInfo>;

/** Stored original inline styles, keyed by CSS property name */
export type StyleOriginals = Map<HTMLElement, Record<string, string>>;

/** Callback for when the user changes a tool assignment */
export type OnSlotChange = (
  fieldName: string,
  newValue: string | string[]
) => void;
