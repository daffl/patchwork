
import { PeerId } from "@automerge/react";
import { Individual, Signer } from "@keyhive/keyhive";
import { peerIdFromSigner } from "@automerge/automerge-keyhive-network-adapter";
import { User } from "./identities";
import { StateDB } from "./db";

export type Active = {
  keyPair: CryptoKeyPair;
  peerId: PeerId;
  // FIXME: Right now we need to overwrite this on rehydration
  individual: Individual | null;
  // FIXME: Right now we need to overwrite this on rehydration
  contactCard: string | null; // JSON string of ContactCard
  // FIXME: Right now we need to overwrite this on rehydration
  signer: Signer;
  user: User;
};

export async function loadOrGenerateActive(
  db: StateDB<Active>,
): Promise<Active> {
  let active: Active;

  const maybeActive = await db.load();
  if (maybeActive) {
    active = maybeActive;
    const signer = await Signer.webCryptoSigner(active.keyPair);
    active.signer = signer;
  } else {
    try {
      const keyPair = await crypto.subtle.generateKey(
        {
          name: "Ed25519",
        },
        true,
        ["sign", "verify"],
      );
      const signer = await Signer.webCryptoSigner(keyPair);
      const peerId = peerIdFromSigner(signer);

      active = {
        keyPair: keyPair,
        peerId: peerId,
        signer: signer,
        individual: null,
        contactCard: null,
        user: {
          peerId: peerId,
          avatar: null,
        }
      };
      db.store(active);
    } catch (error) {
      console.error("Error creating signer: ", error);
      throw error;
    }
  }
  return active;
}
