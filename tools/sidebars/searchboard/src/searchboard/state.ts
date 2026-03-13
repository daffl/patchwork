import { createSignal, createMemo } from "solid-js";

export const [searchQuery, setSearchQuery] = createSignal("");
export const [isSearching, setIsSearching] = createSignal(false);

export const [filter, setFilter] = createSignal("");

const filterTerms = createMemo(() =>
  filter().split(/\s+/).filter(Boolean),
);

export function filterMatches(string: string) {
  const lower = string?.toLowerCase();
  if (!lower) return false;
  const terms = filterTerms();
  return terms.length > 0 && terms.every((t) => lower.includes(t));
}

export const [renaming, setRenaming] = createSignal("");
