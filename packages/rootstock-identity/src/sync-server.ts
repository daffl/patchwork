import { PeerId } from "@automerge/automerge-repo/slim";
import { ContactCard, Individual, Keyhive } from "@keyhive/keyhive/slim";
import { uint8ArrayToHex } from "./utilities";
import { Phonebook } from "./phonebook";

export type SyncServer = {
  individual: Individual;
  contactCard: string;
  peerId: PeerId;
  avatar: Uint8Array;
};

export async function syncServerFromContactCard(
  contactCardJson: string,
  serverPeerId: PeerId,
  keyhive: Keyhive
): Promise<SyncServer> {
  const serverContactCard = ContactCard.fromJson(contactCardJson);
  const serverIndividual: Individual =
    keyhive.receiveContactCard(serverContactCard);

  const avatarFile = await fetch("/HAL-9000.webp");
  const arrayBuffer = await avatarFile.arrayBuffer();
  const avatar = new Uint8Array(arrayBuffer);
  return {
    individual: serverIndividual,
    contactCard: contactCardJson,
    peerId: serverPeerId,
    avatar: avatar,
  };
}

export function addServerToPhonebook(server: SyncServer, doc: Phonebook) {
  const serverHexId = uint8ArrayToHex(server.individual.id.toBytes());
  if (!doc.contacts[serverHexId]) {
    doc.contacts[serverHexId] = {
      peerId: server.peerId,
      name: "Demo Sync Server",
      avatar: server.avatar,
    };
  } else {
    if (!doc.contacts[serverHexId].avatar) {
      doc.contacts[serverHexId].avatar = server.avatar;
    }
  }
}
