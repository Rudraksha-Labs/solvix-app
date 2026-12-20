import type { Database, Executor } from "@/lib/db";
import { attachFile, fileFacts, releaseFile, type FileStorage } from "@/modules/files";

/**
 * The files a Setting names (Payment Methods work, ticket 02; spec, "Saving attaches and
 * releases"): a payment picture is a File of kind "image" an Admin uploaded. A save checks that
 * every new one is a kept picture nothing else uses and attaches it in the same transaction;
 * after the save, each file no longer named is deleted from storage. A refused save attaches
 * nothing and deletes nothing.
 */

/** A file a Setting names, with the path of its field for a refusal's reason. */
export type NamedFile = { readonly fileId: string; readonly path: string };

const AGAIN = "Upload the payment picture again.";

/** The named files that `from` did not name: those a save must check and attach. */
function newFiles(from: readonly NamedFile[], to: readonly NamedFile[]): NamedFile[] {
  const before = new Set(from.map((file) => file.fileId));
  return to.filter((file) => !before.has(file.fileId));
}

/** A kept picture, uploaded and checked, that nothing has attached yet. */
async function usable(tx: Executor, fileId: string): Promise<boolean> {
  const facts = await fileFacts(tx, fileId);
  return facts?.kind === "image" && !facts.attached;
}

/**
 * Checks and attaches the files a change names for the first time; answers the reason for each
 * one that may not be used, and then attaches none.
 */
export async function keepNewFiles(
  tx: Executor,
  files: { readonly from: readonly NamedFile[]; readonly to: readonly NamedFile[] },
  at: Date,
): Promise<Record<string, string> | null> {
  const fresh = newFiles(files.from, files.to);
  const problems: Record<string, string> = {};
  for (const file of fresh) if (!(await usable(tx, file.fileId))) problems[file.path] = AGAIN;
  if (Object.keys(problems).length > 0) return problems;
  await Promise.all(fresh.map((file) => attachFile(tx, file.fileId, at)));
  return null;
}

/**
 * Deletes, from storage and the records, each file `from` named that `to` does not. A file the
 * store cannot remove now stays attached and is tried no more: the Setting is already saved.
 */
export async function releaseOldFiles(
  db: Database,
  storage: () => FileStorage,
  files: { readonly from: readonly NamedFile[]; readonly to: readonly NamedFile[] },
): Promise<void> {
  const gone = newFiles(files.to, files.from);
  for (const file of gone) {
    try {
      await releaseFile(db, storage(), file.fileId);
    } catch {
      // The store could not be reached; the old picture is kept rather than the save undone.
    }
  }
}
