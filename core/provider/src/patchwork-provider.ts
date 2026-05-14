export type LookupFn<T = unknown> = (url: string) => T;

export interface PatchworkProviderElement<T = unknown> extends HTMLElement {
  name: string | null;
  lookup: LookupFn<T> | null;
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

export function lookup<T>(
  element: HTMLElement,
  name: string
): T | undefined {
  const docUrl = (element as unknown as { docUrl?: string | null }).docUrl;
  if (docUrl == null) return undefined;

  const selector = `patchwork-provider[name="${CSS.escape(name)}"]`;

  let node: Node | null = element.parentNode ?? null;
  while (node) {
    if (node instanceof Element) {
      const provider = node.closest(selector) as
        | PatchworkProviderElement<T>
        | null;
      if (provider) {
        return provider.lookup?.(docUrl) as T | undefined;
      }
    }
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }

  return undefined;
}
