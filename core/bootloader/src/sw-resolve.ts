/**
 * Shared automerge URL resolution logic used by both the full service worker
 * and the isolated (minimal) service worker.
 */

import {
  type Repo,
  isValidAutomergeUrl,
  parseAutomergeUrl,
  stringifyAutomergeUrl,
} from "@automerge/automerge-repo/slim";
import { hasHeads } from "@automerge/automerge/slim";
import { resolvePath } from "@inkandswitch/patchwork-filesystem";

const DEFAULT_RESOLVE_TIMEOUT_MS = 30_000;

/**
 * Resolve an automerge: URL to an HTTP Response containing the file content.
 *
 * The URL is expected in the format produced by
 * `getImportableUrlFromAutomergeUrl` — i.e. `automerge:<docId>[#<heads>]/<path>`.
 *
 * If no heads are specified, returns a 307 redirect to the same URL with the
 * latest heads pinned so the browser can cache the result.
 */
export async function resolveAutomergeUrl(
  repo: Repo,
  automergeURL: URL,
  timeoutMs: number = DEFAULT_RESOLVE_TIMEOUT_MS
): Promise<Response> {
  const href = automergeURL.href;
  const [maybeAutomergeUrl, ...path] = href.split("/");

  if (!isValidAutomergeUrl(maybeAutomergeUrl)) {
    return new Response("invalid automerge url", { status: 400 });
  }

  // Trim trailing empty path segment
  if (path.length && !path[path.length - 1]) path.pop();

  const { heads, hexHeads, documentId } = parseAutomergeUrl(maybeAutomergeUrl);
  const signal = AbortSignal.timeout(timeoutMs);

  if (!heads) {
    const folder = await repo.find(maybeAutomergeUrl, { signal });
    const latestHeads = folder.heads();
    const url = stringifyAutomergeUrl({ documentId, heads: latestHeads });
    let location = `/${encodeURIComponent(url)}`;
    if (path.length) location += `/${path.join("/")}`;
    return Response.redirect(location, 307);
  }

  // Load by documentId only so we can verify the requested heads are actually
  // in our local history. repo.find with a heads-bearing URL returns a view
  // at those heads, which silently materializes garbage if we never synced them.
  const baseHandle = await repo.find(stringifyAutomergeUrl({ documentId }), {
    signal,
  });
  if (!hasHeads(baseHandle.doc(), hexHeads ?? [])) {
    return new Response("heads not found", { status: 404 });
  }
  const rootHandle = baseHandle.view(heads);

  const resolved = await resolvePath(
    repo,
    rootHandle,
    path.map(decodeURIComponent)
  );

  if (!resolved) {
    throw new Error(
      `couldn't resolve ${path.join("/")} in folder at ${maybeAutomergeUrl}`
    );
  }

  const body: BodyInit =
    resolved.content instanceof Uint8Array
      ? (new Uint8Array(resolved.content) as BlobPart)
      : resolved.content;

  const headers = new Headers({ "content-type": resolved.type });
  headers.set("cross-origin-embedder-policy", "credentialless");
  headers.set("cross-origin-resource-policy", "cross-origin");

  return new Response(body, { status: 200, headers });
}

/**
 * Check whether a request URL encodes an automerge: URL in its pathname.
 *
 * Returns the decoded `automerge:` URL if so, or `undefined` if the request
 * is a regular HTTP fetch. Only matches requests whose origin equals the
 * service worker's own origin.
 */
export function tryParseSpecialUrl(
  requestUrl: URL,
  selfLocation: { hostname: string; port: string; protocol: string }
): URL | undefined {
  if (
    requestUrl.hostname == selfLocation.hostname &&
    requestUrl.port == selfLocation.port &&
    requestUrl.protocol == selfLocation.protocol
  ) {
    try {
      return new URL(decodeURIComponent(requestUrl.pathname.slice(1)));
    } catch {}
  }
  return undefined;
}
