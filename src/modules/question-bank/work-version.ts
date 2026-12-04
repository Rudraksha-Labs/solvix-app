import { eq } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { sameValue, toTestFile, type Work } from "@/lib/test-form";
import { checkTest, namedMedia, type TestFile } from "@/lib/test-format";

import { record, type ChangeInput } from "./changes";
import { latestVersions } from "./reads";
import { linkMedia, type KeptMedia } from "./save";
import { testMedia, testVersions } from "./tables";
import { writeContent } from "./versions";
import { workFiles } from "./work-rows";

/**
 * The form's work becoming the Test's content (ADR 0009; ticket 18's version rule): only a whole
 * value of the format is written, to the version the rule gives, with the files uploaded from the
 * form that it names. A change that makes a new version, or the first one, is recorded.
 */

type Locked = { readonly id: string; readonly state: string };
type Saving = ChangeInput & { readonly work: Work };

/** The files uploaded from the form that the content names. */
async function namedUploads(tx: Executor, testId: string, test: TestFile): Promise<KeptMedia[]> {
  const names = new Set(namedMedia(test).map((item) => item.name));
  return (await workFiles(tx, testId)).filter((file) => names.has(file.name));
}

/** Whether the version already has each of these files under its name. */
async function linked(
  tx: Executor,
  versionId: string,
  media: readonly KeptMedia[],
): Promise<boolean> {
  const rows = await tx
    .select({ name: testMedia.name, fileId: testMedia.fileId })
    .from(testMedia)
    .where(eq(testMedia.versionId, versionId));
  const kept = new Map(rows.map((row) => [row.name, row.fileId]));
  return media.every((file) => kept.get(file.name) === file.fileId);
}

async function firstVersion(
  tx: Executor,
  input: Saving,
  content: TestFile,
  media: readonly KeptMedia[],
): Promise<number> {
  const [made] = await tx
    .insert(testVersions)
    .values({ testId: input.testId, number: 1, content, createdAt: input.at })
    .returning({ id: testVersions.id });
  if (made === undefined) throw new Error("The Test Version was not saved.");
  await linkMedia(tx, made.id, media, input.at);
  await record(tx, input, "gave the Test its content");
  return 1;
}

/**
 * Writes the work as the Test's content when the format accepts it; answers the newest
 * version's number (null while there is none).
 */
export async function keepVersion(
  tx: Executor,
  test: Locked,
  input: Saving,
): Promise<number | null> {
  const checked = checkTest(toTestFile(input.work));
  const latest = (await latestVersions(tx, [test.id])).get(test.id);
  if (!checked.ok) return latest?.number ?? null;
  const media = await namedUploads(tx, test.id, checked.test);
  if (latest === undefined) return firstVersion(tx, input, checked.test, media);
  if (sameValue(latest.test, checked.test) && (await linked(tx, latest.versionId, media)))
    return latest.number;
  const written = await writeContent(tx, test, checked.test, input.at);
  await linkMedia(tx, written.versionId, media, input.at);
  if (written.number !== latest.number) await record(tx, input, "changed the Test's content");
  return written.number;
}
