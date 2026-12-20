import type { Database, Executor } from "@/lib/db";
import { readAddress, storeStream, type FileStorage, type StoreRefusal } from "@/modules/files";

import { readSetting } from "./settings";

/**
 * Payment pictures (Payment Methods work, tickets 02 and 03; spec, "Payment pictures are Files"
 * and "Students read pictures through the Settings check"): an Admin's upload kept as a File of
 * kind "image" (PNG, JPG or WebP, 2 MB, re-encoded), unattached until Settings › Premium is saved;
 * and a read address for each picture the current Premium Setting names, for nobody else's file.
 */

export type KeepPictureResult =
  | { readonly ok: true; readonly fileId: string; readonly previewUrl: string }
  | { readonly ok: false; readonly reason: StoreRefusal };

/** How long an Admin's preview of a picture they just uploaded can be read. */
const PREVIEW_SECONDS = 5 * 60;

/** Keeps a payment picture an Admin uploaded, with an address to preview it. */
export async function keepPaymentPicture(
  db: Database,
  storage: FileStorage,
  input: {
    readonly adminId: string;
    readonly stream: AsyncIterable<Uint8Array>;
    readonly at: Date;
  },
): Promise<KeepPictureResult> {
  const kept = await storeStream(db, storage, {
    uploader: { userId: input.adminId, role: "admin" },
    kind: "image",
    stream: input.stream,
    at: input.at,
  });
  if (!kept.ok) return kept;
  const preview = await readAddress(db, storage, {
    fileId: kept.file.id,
    at: input.at,
    mayRead: () => true,
    seconds: PREVIEW_SECONDS,
  });
  return { ok: true, fileId: kept.file.id, previewUrl: preview?.url ?? "" };
}

/**
 * A read address for each Payment Method's picture, by the picture's id: given only for a file the
 * current Premium Setting names, lasting `seconds` (an hour for a Student's pop-up left open). A
 * picture missing from the store has no address.
 */
export async function paymentPictureAddresses(
  db: Executor,
  storage: FileStorage,
  input: { readonly at: Date; readonly seconds: number },
): Promise<ReadonlyMap<string, string>> {
  const { paymentMethods } = await readSetting(db, "premium");
  const named = new Set(paymentMethods.map((method) => method.pictureFileId));
  const found = await Promise.all(
    [...named].map(async (fileId): Promise<[string, string] | null> => {
      const address = await readAddress(db, storage, {
        ...{ fileId, at: input.at, seconds: input.seconds },
        mayRead: (file) => file.kind === "image" && named.has(file.id),
      });
      return address === null ? null : [fileId, address.url];
    }),
  );
  return new Map(found.filter((entry) => entry !== null));
}
