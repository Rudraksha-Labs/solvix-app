import type { Executor } from "@/lib/db";
import { readAddress, type FileStorage } from "@/modules/files";
import { versionFile } from "@/modules/question-bank";

/**
 * A Test Version's kept files by short-lived addresses (ADR 0005): for an open Attempt's sheet
 * and for a submitted Attempt's diagrams on its Result, only ever for the Attempt's own Student.
 */

export type Signing = { readonly storage: FileStorage; readonly at: Date };

/**
 * An hour, the longest an address may last: a Listening part's map is first asked for when its
 * part starts, long after the page was opened (decision 249).
 */
const TEST_FILE_SECONDS = 60 * 60;

/** Each named file's short-lived address, in order (null where none is named or kept). */
export async function addresses(
  db: Executor,
  signing: Signing,
  versionId: string,
  names: readonly (string | undefined)[],
): Promise<readonly (string | null)[]> {
  const { storage, at } = signing;
  return Promise.all(
    names.map(async (name) => {
      const fileId = name === undefined ? null : await versionFile(db, versionId, name);
      if (fileId === null) return null;
      const address = await readAddress(db, storage, {
        fileId,
        at,
        mayRead: () => true,
        seconds: TEST_FILE_SECONDS,
      });
      return address?.url ?? null;
    }),
  );
}
