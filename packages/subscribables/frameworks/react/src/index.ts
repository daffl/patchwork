import { useEffect, useState } from "react";

interface Listenable<T> {
  get(): T;
  listen(callback: (value: T) => void): () => void;
}

export function useSubscribe<T>(store: Listenable<T>): T;
export function useSubscribe<T>(store?: Listenable<T>): T | undefined;
export function useSubscribe<T>(store?: Listenable<T>): T | undefined {
  const forceUpdate = useForceUpdate();

  // we can't use useSyncExternalStore here because it ignores updates
  // if the value returned by getSnapshot is the same as the previous value
  // this means it won't work with mutable annotation objects where .get() returns this
  useEffect(() => {
    if (!store) return;
    return store.listen(() => {
      forceUpdate();
    });
  }, [store]);

  return store ? store.get() : undefined;
}

function useForceUpdate(): () => void {
  const [, setState] = useState({});
  return () => setState({});
}
