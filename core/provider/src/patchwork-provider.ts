import {
  isValidAutomergeUrl,
  type AutomergeUrl,
} from "@automerge/automerge-repo";

export type LookupFn<T = unknown, A = unknown> = (
  automergeUrl: AutomergeUrl | null,
  args?: A
) => T;

export interface PatchworkProviderElement<
  T = unknown,
  A = unknown,
> extends HTMLElement {
  name: string | null;
  lookup: LookupFn<T, A> | null;
}

export interface RegisterPatchworkProviderElementParams {
  name?: string;
}

export function registerPatchworkProviderElement(
  params: RegisterPatchworkProviderElementParams = {}
): void {
  const tagName = params.name ?? "patchwork-provider";

  if (customElements.get(tagName)) {
    console.error(`can't redefine a custom element. defining "${tagName}"`);
    return;
  }

  customElements.define(
    tagName,
    class PatchworkProviderElement extends HTMLElement {
      #lookup: LookupFn | null = null;

      connectedCallback() {
        if (!this.style.display) {
          this.style.display = "contents";
        }
      }

      get name(): string | null {
        return this.getAttribute("name");
      }

      set name(value: string | null) {
        if (value == null) {
          this.removeAttribute("name");
        } else {
          this.setAttribute("name", value);
        }
      }

      get lookup(): LookupFn | null {
        return this.#lookup;
      }

      set lookup(fn: LookupFn | null) {
        this.#lookup = fn;
      }
    }
  );
}

// Walk up the DOM looking for a `<patchwork-provider name=...>` ancestor and
// invoke its `lookup` with the closest `<patchwork-view>`'s `doc-url`. If a
// provider needs a different URL, it can read its own override out of `args`
// (whose shape is defined by the provider).
export function lookup<T, A = unknown>(
  element: HTMLElement,
  name: string,
  args?: A
): T | undefined {
  const selector = `patchwork-provider[name="${CSS.escape(name)}"]`;
  const automergeUrl = closestDocUrl(element);

  let node: Node | null = element.parentNode ?? null;
  while (node) {
    if (node instanceof Element) {
      const provider = node.closest(selector) as PatchworkProviderElement<
        T,
        A
      > | null;
      if (provider) {
        return provider.lookup?.(automergeUrl, args) as T | undefined;
      }
    }
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }

  return undefined;
}

function closestDocUrl(element: HTMLElement): AutomergeUrl | null {
  const view = element.closest("patchwork-view");
  if (!view) return null;
  const attr = view.getAttribute("doc-url");
  if (!attr) return null;
  return isValidAutomergeUrl(attr) ? attr : null;
}
