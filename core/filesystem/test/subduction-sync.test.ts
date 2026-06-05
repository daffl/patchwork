/**
 * Integration tests hitting the real Subduction server.
 * Verifies every tool folder doc listed in the settings doc is
 * retrievable. Opt-in only (RUN_LIVE_SYNC) — see below.
 */

import { describe, it, expect, afterEach } from "vitest";
import {
  Repo,
  type PeerId,
  type AutomergeUrl,
} from "@automerge/automerge-repo";

const SUBDUCTION_SERVER = "wss://subduction.sync.inkandswitch.com";
const SETTINGS_DOC_URL =
  "automerge:2uZrhZ7G2NJxryZSMWSdDNFCke8C" as AutomergeUrl;
const FIND_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 60_000;

/**
 * These tests hit the real production Subduction server, so they are
 * network-dependent and brittle (offline runs hang, prod data drifts).
 * They are skipped by default and only run when RUN_LIVE_SYNC is set
 * (e.g. `pnpm test:live`). CI leaves it unset.
 */
const LIVE = !!process.env.RUN_LIVE_SYNC;

function withTimeout<T>(p: Promise<T>, ms: number, label = ""): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`timeout ${ms}ms: ${label}`)), ms)
    ),
  ]);
}

interface SettingsDoc {
  modules?: string[];
}
interface FolderDoc {
  title?: string;
  docs?: Array<{ name: string; type: string; url: string }>;
  lastSyncAt?: number;
}

const repos: Repo[] = [];
function mkRepo(id: string): Repo {
  const r = new Repo({
    peerId: id as PeerId,
    subductionWebsocketEndpoints: [SUBDUCTION_SERVER],
  });
  repos.push(r);
  return r;
}
afterEach(async () => {
  await Promise.all(repos.map((r) => r.shutdown().catch(() => {})));
  repos.length = 0;
});

// ── Tests ──────────────────────────────────────────────────────────────

describe.skipIf(!LIVE)("subduction server sync", () => {
  it(
    "finds the settings doc with at least one module",
    async () => {
      const repo = mkRepo("t-settings");
      await repo.networkSubsystem.whenReady();
      const h = await withTimeout(
        repo.find<SettingsDoc>(SETTINGS_DOC_URL),
        FIND_TIMEOUT_MS,
        "settings"
      );
      const doc = h.doc();
      expect(doc.modules).toBeDefined();
      // Prod data drifts; assert presence rather than an exact count.
      expect(doc.modules!.length).toBeGreaterThan(0);
      console.log(`settings doc: ${doc.modules!.length} modules`);
    },
    TEST_TIMEOUT_MS
  );

  it(
    "finds a known-good folder doc (codemirror-base)",
    async () => {
      const repo = mkRepo("t-good");
      await repo.networkSubsystem.whenReady();
      const h = await withTimeout(
        repo.find<FolderDoc>(
          "automerge:uB1jzug4TNGNNp4Ht3AFYayrZ6M" as AutomergeUrl
        ),
        FIND_TIMEOUT_MS,
        "codemirror-base"
      );
      const doc = h.doc();
      console.log(
        `codemirror-base: title="${doc.title}" docs=${doc.docs?.length}`
      );
      expect(doc.title).toBeDefined();
      expect(doc.docs!.length).toBeGreaterThan(0);
    },
    TEST_TIMEOUT_MS
  );

  it(
    "finds patchwork-frame folder doc",
    async () => {
      const repo = mkRepo("t-pf");
      await repo.networkSubsystem.whenReady();
      const h = await withTimeout(
        repo.find<FolderDoc>(
          "automerge:2ibDxPG2765oqtWvSigFBeCaGCfn" as AutomergeUrl
        ),
        FIND_TIMEOUT_MS,
        "patchwork-frame"
      );
      const doc = h.doc();
      console.log(
        `patchwork-frame: title="${doc.title}" docs=${doc.docs?.length}`
      );
      expect(doc.title).toBeDefined();
      expect(doc.docs!.length).toBeGreaterThan(0);
    },
    TEST_TIMEOUT_MS
  );

  it(
    "finds every module folder doc listed in the settings doc",
    async () => {
      const repo = mkRepo("t-all");
      await repo.networkSubsystem.whenReady();

      const sh = await withTimeout(
        repo.find<SettingsDoc>(SETTINGS_DOC_URL),
        FIND_TIMEOUT_MS,
        "settings"
      );
      const modules = sh.doc().modules ?? [];
      expect(modules.length).toBeGreaterThan(0);

      const results = await Promise.all(
        modules.map(async (url) => {
          try {
            const h = await withTimeout(
              repo.find<FolderDoc>(url as AutomergeUrl),
              FIND_TIMEOUT_MS,
              url.slice(10, 30)
            );
            const doc = h.doc();
            const hasDocs = (doc?.docs?.length ?? 0) > 0;
            console.log(
              `  ${hasDocs ? "OK" : "EMPTY"}: ${url.slice(10, 30)} title="${doc?.title}" docs=${doc?.docs?.length ?? 0}`
            );
            return { url, ok: hasDocs };
          } catch (err: any) {
            console.log(`  TIMEOUT: ${url.slice(10, 30)}`);
            return { url, ok: false };
          }
        })
      );

      const ok = results.filter((r) => r.ok).length;
      console.log(`\nAll modules: ${ok}/${modules.length} have docs`);
      expect(ok).toBe(modules.length);
    },
    TEST_TIMEOUT_MS
  );
});
