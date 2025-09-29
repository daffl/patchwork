import { PeerId, StorageAdapterInterface } from "@automerge/react";
import { Individual, Keyhive, Signer } from "@keyhive/keyhive/slim";
import { peerIdFromSigner } from "@automerge/automerge-keyhive-network-adapter";
import { Contact } from "./phonebook";

const ACTIVE_DB_KEY: string = "active-key-pair-2";

async function serializeKeyPair(keyPair: CryptoKeyPair): Promise<Uint8Array> {
  const publicKey = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKey = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const stringified = JSON.stringify({ publicKey, privateKey });
  console.log(stringified);
  return new TextEncoder().encode(stringified);
}

async function deserializeKeyPair(bytes: Uint8Array): Promise<CryptoKeyPair> {
  const decoded = new TextDecoder().decode(bytes);
  const { publicKey: publicKeyStr, privateKey: privateKeyStr } =
    JSON.parse(decoded);
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    publicKeyStr,
    "Ed25519",
    true,
    publicKeyStr.key_ops
  );
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    privateKeyStr,
    "Ed25519",
    true,
    privateKeyStr.key_ops
  );
  return { publicKey, privateKey };
}

export type Active = {
  keyPair: CryptoKeyPair;
  peerId: PeerId;
  // FIXME: Right now we need to overwrite this on rehydration
  individual: Individual | null;
  // FIXME: Right now we need to overwrite this on rehydration
  contactCard: string | null; // JSON string of ContactCard
  // FIXME: Right now we need to overwrite this on rehydration
  signer: Signer;
  // FIXME: this shouldn't be part of rootstock
  contact: Contact;
};

export async function loadOrCreateSigner(db: StorageAdapterInterface): Promise<{
  keyPair: CryptoKeyPair;
  signer: Signer;
}> {
  let keyPair: CryptoKeyPair;
  let signer: Signer;

  const maybeKeyPairBytes = await db.load([ACTIVE_DB_KEY]);
  if (maybeKeyPairBytes) {
    keyPair = await deserializeKeyPair(maybeKeyPairBytes);
    signer = await Signer.webCryptoSigner(keyPair);
  } else {
    try {
      keyPair = await crypto.subtle.generateKey(
        {
          name: "Ed25519",
        },
        true,
        ["sign", "verify"]
      );
      signer = await Signer.webCryptoSigner(keyPair);
      await storeActiveKeyPair(keyPair, db);
    } catch (error) {
      console.error("Error creating signer: ", error);
      throw error;
    }
  }
  return {
    keyPair: keyPair,
    signer: signer,
  };
}

export async function createActive(
  keyPair: CryptoKeyPair,
  signer: Signer,
  keyhive: Keyhive
): Promise<Active> {
  const contactCard = await keyhive.contactCard();
  const individual: Individual = keyhive.receiveContactCard(contactCard);
  const peerId = peerIdFromSigner(signer);
  return {
    keyPair: keyPair,
    peerId: peerId,
    signer: signer,
    individual: individual,
    contactCard: contactCard.toJson(),
    contact: {
      peerId: peerId,
      avatar: null,
    },
  };
}

export async function storeActiveKeyPair(
  keyPair: CryptoKeyPair,
  db: StorageAdapterInterface
): Promise<void> {
  db.save([ACTIVE_DB_KEY], await serializeKeyPair(keyPair));
}
