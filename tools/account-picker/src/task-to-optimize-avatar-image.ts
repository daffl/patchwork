import type { AutomergeUrl } from "@automerge/automerge-repo";
import type { RegisteredContactDoc } from "./types";

export default async function (contactDocUrl: AutomergeUrl) {
  const contactHandle = await repo.find<RegisteredContactDoc>(contactDocUrl);

  const { avatarUrl } = contactHandle.doc();
  const avatarHandle = await repo.find<any>(avatarUrl!);
  const { content, extension, mimeType, name } = avatarHandle.doc();

  const processedContent = await resizeImage(content);

  const processedAvatarHandle = await repo.create2<any>();
  processedAvatarHandle.change((doc) => {
    doc.content = processedContent;
    doc.extension = extension;
    doc.mimeType = mimeType;
    doc.name = name;
  });

  contactHandle.change((doc) => {
    doc.processedAvatarUrl = processedAvatarHandle.url;
  });

  return processedAvatarHandle.url;
}

async function resizeImage(bytes: Uint8Array<ArrayBuffer>) {
  const inputBlob = new Blob([bytes]);
  const bitmap = await createImageBitmap(inputBlob);
  const canvas = new OffscreenCanvas(128, 128);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, 128, 128);
  const outputBlob = await canvas.convertToBlob({
    type: "image/webp",
    quality: 0.8,
  });
  const newBytes = new Uint8Array(await outputBlob.arrayBuffer());
  bitmap.close();
  return newBytes;
}
