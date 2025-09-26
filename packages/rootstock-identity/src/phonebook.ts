import { AutomergeUrl, Repo } from "@automerge/react";
import { PeerId } from "@automerge/react";

const PHONEBOOK_DOC_URL_KEY = `identities-doc-url-8`;

export type Contact = {
  peerId: PeerId;
  name?: string;
  avatar: Uint8Array | null;
};

// Maps hexId to Contact
export type Contacts = Record<string, Contact>;

// Maps Doc URL to doc Identifier
export type DocIds = Record<string, Uint8Array>;

// Maps Doc URL to Group Identifier
export type DocGroups = Record<string, Uint8Array>;

export type Phonebook = {
  contacts: Contacts;
  ids: DocIds;
  groups: DocGroups;
};

export const setPhonebookUrl = (url: AutomergeUrl): void => {
  localStorage.setItem(PHONEBOOK_DOC_URL_KEY, url);
};

export async function getOrCreatePhonebook(
  repo: Repo,
  hardcodedSyncServerContactCardJson: string
): Promise<AutomergeUrl> {
  // Check if we already have an identities document
  // const existingId = localStorage.getItem(IDENTITIES_DOC_URL_KEY);
  // if (existingId) {
  //   return existingId as AutomergeUrl;
  // }

  const contacts: Contacts = {};
  const avatarFile = await fetch("/HAL-9000.webp");
  const arrayBuffer = await avatarFile.arrayBuffer();
  const avatarData = new Uint8Array(arrayBuffer);
  contacts[hardcodedSyncServerContactCardJson] = {
    peerId: "1/Qebw9O69oH8T/ejYMhFup0tNBh69I3ytGqsmIl358=" as PeerId, // Keep peerId for backwards compatibility
    name: "Demo Sync Server",
    avatar: avatarData,
  };

  // Otherwise create one and (synchronously) store it
  const phonebook = repo.create<Phonebook>({
    contacts: contacts,
    ids: {},
    groups: {},
  });
  // localStorage.setItem(PHONEBOOK_DOC_URL_KEY, phonebookDoc.url);
  return phonebook.url;
}
