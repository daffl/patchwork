import { createSignal, onCleanup, type Accessor } from "solid-js";

interface Listenable<T> {
  get(): T;
  listen(callback: (value: T) => void): () => void;
}

export function useSubscribe<T>(store: Listenable<T>): Accessor<T>;
export function useSubscribe<T>(store?: Listenable<T>): Accessor<T | undefined>;
export function useSubscribe<T>(store?: Listenable<T>): Accessor<T | undefined> {
  if (!store) return () => undefined;

  // equals: false because annotation objects return the same reference from .get()
  // but their contents change — we need Solid to always propagate the update
  const [value, setValue] = createSignal<T>(store.get(), { equals: false });
  const unsub = store.listen((v) => setValue(() => v));
  onCleanup(unsub);
  return value;
}
