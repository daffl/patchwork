import {
  Archive,
  CiphertextStore,
  Keyhive,
  Signer,
} from "@keyhive/keyhive/slim";
import {
  AutomergeUrl,
  StorageAdapterInterface,
} from "@automerge/automerge-repo";
import { uint8ArrayToHex } from "./utilities";
import { Active } from "./active";
import { KeyhiveNetworkAdapter } from "@automerge/automerge-keyhive-network-adapter";
import { SyncServer } from "./sync-server";

const KEYHIVE_DB_KEY: string = "keyhive";

export type KeyhiveArchiveBytes = Uint8Array;

export async function loadOrGenerateKeyhive(
  db: StorageAdapterInterface,
  signer: Signer,
  event_handler: (...args: unknown[]) => void
): Promise<Keyhive> {
  const keyhiveArchiveChunks = await db.loadRange([KEYHIVE_DB_KEY]);
  console.log(keyhiveArchiveChunks);
  if (keyhiveArchiveChunks.length > 0) {
    const firstChunk = keyhiveArchiveChunks[0];
    // TODO: Something went wrong if data is missing.
    if (firstChunk.data) {
      const firstArchive = new Archive(firstChunk.data);
      try {
        console.log("Attempting to load Keyhive archive");
        let store = CiphertextStore.newInMemory();
        const kh = firstArchive.tryToKeyhive(store, signer, event_handler);
        keyhiveArchiveChunks
          .slice(1, keyhiveArchiveChunks.length)
          .forEach(async (chunk) => {
            if (chunk.data) {
              await kh.ingestArchive(new Archive(chunk.data));
            }
          });
        console.log("Successfully loaded Keyhive from archive");
        await saveKeyhiveWithHash(kh, db);
        keyhiveArchiveChunks.forEach(async (chunk) => {
          await db.remove(chunk.key);
        });
        return kh;
      } catch (error: unknown) {
        const jsError = (error as { toError: () => Error }).toError();
        console.log("Failed to load Keyhive archive:", jsError);
      }
    }
  }

  const store = CiphertextStore.newInMemory();
  const kh = await Keyhive.init(signer, store, event_handler);
  await saveKeyhiveWithHash(kh, db);
  return kh;
}

export async function saveKeyhiveWithHash(
  kh: Keyhive,
  db: StorageAdapterInterface
) {
  const khBytes = kh.toArchive().toBytes();
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(khBytes));
  await db.save(
    [KEYHIVE_DB_KEY, uint8ArrayToHex(new Uint8Array(hash))],
    khBytes
  );
}

export type KeyhiveKit = {
  active: Active;
  keyhive: Keyhive;
  syncServer: SyncServer;
  accountUrl: AutomergeUrl;

  // todo remove
  storeKeyhive: (kh: Keyhive, shouldSync?: boolean) => Promise<void>;
  keyhiveStorage: StorageAdapterInterface;
  keyhiveAdapter: KeyhiveNetworkAdapter;
};
