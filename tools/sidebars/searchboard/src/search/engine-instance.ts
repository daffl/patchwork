import type { IndexEngine } from "./engine.ts";

let _instance: IndexEngine | null = null;

export function getSharedEngine(): IndexEngine | null {
  return _instance;
}

export function setSharedEngine(engine: IndexEngine | null): void {
  _instance = engine;
}
