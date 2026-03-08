import type { ParsedQuery } from "./types.ts";

/**
 * Parse a search string into structured terms, phrases, and filters.
 *
 * Syntax:
 *   bare words       -> terms (split on whitespace)
 *   "quoted strings"  -> phrases (exact match)
 *   key:value         -> filters (e.g. type:markdown)
 */
export function parseQuery(input: string): ParsedQuery {
  const terms: string[] = [];
  const phrases: string[] = [];
  const filters: Record<string, string> = {};

  let i = 0;
  const len = input.length;

  while (i < len) {
    // skip whitespace
    if (input[i] === " " || input[i] === "\t") {
      i++;
      continue;
    }

    // quoted phrase
    if (input[i] === '"') {
      i++;
      let phrase = "";
      while (i < len && input[i] !== '"') {
        phrase += input[i];
        i++;
      }
      if (i < len) i++; // skip closing quote
      const trimmed = phrase.trim();
      if (trimmed) phrases.push(trimmed);
      continue;
    }

    // read a token (non-whitespace run)
    let token = "";
    while (i < len && input[i] !== " " && input[i] !== "\t") {
      // handle quoted value in key:"value" form
      if (input[i] === '"') {
        i++;
        while (i < len && input[i] !== '"') {
          token += input[i];
          i++;
        }
        if (i < len) i++; // skip closing quote
      } else {
        token += input[i];
        i++;
      }
    }

    if (!token) continue;

    // key:value filter
    const colonIdx = token.indexOf(":");
    if (colonIdx > 0 && colonIdx < token.length - 1) {
      const key = token.slice(0, colonIdx);
      const value = token.slice(colonIdx + 1);
      filters[key] = value;
    } else {
      terms.push(token.toLowerCase());
    }
  }

  return { terms, phrases, filters };
}
