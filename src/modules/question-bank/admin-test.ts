import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import {
  groupsOf,
  laterReleaseParts,
  namedMedia,
  testMinutes,
  QUESTION_TYPE_NAMES,
  type TestFile,
} from "@/lib/test-format";

import {
  latestVersions,
  rowOf,
  shownOf,
  timesTakenOf,
  type BankRow,
  type Latest,
  type Shown,
  type TestFileState,
} from "./reads";
import type { PartRecording } from "./recordings";
import { tests } from "./tables";

/** One Test as its page shows it (stories 209, 213 and 226 to 231). */

export type AdminTest = BankRow & {
  readonly minutes: number;
  readonly version: number;
  readonly questionTypes: readonly string[];
  readonly files: readonly TestFileState[];
  /** What this Test uses that a later Release shows (README section 12). */
  readonly laterRelease: readonly string[];
  readonly createdAt: Date;
  /** The newest version's content, with its accepted answers: for Admins only, never a Student. */
  readonly content: TestFile;
  /** Each Listening part's recording and whether it plays (ticket 26). */
  readonly recordings: readonly PartRecording[];
};

function adminTestOf(
  found: typeof tests.$inferSelect,
  version: Latest,
  shown: Shown,
  timesTaken: number,
): AdminTest {
  const { present, parts, ...facts } = shown;
  const types = groupsOf(version.test).map((group) => QUESTION_TYPE_NAMES[group.type]);
  return {
    ...rowOf(found),
    ...facts,
    timesTaken,
    recordings: parts,
    content: version.test,
    minutes: testMinutes(version.test),
    version: version.number,
    questionTypes: [...new Set(types)],
    files: namedMedia(version.test).map((item) => ({ ...item, present: present.has(item.name) })),
    laterRelease: laterReleaseParts(version.test),
    createdAt: found.createdAt,
  };
}

/** One Test as its page shows it; null for an unknown or malformed id. */
export async function testForAdmin(db: Executor, testId: string): Promise<AdminTest | null> {
  if (!z.uuid().safeParse(testId).success) return null;
  const [found] = await db.select().from(tests).where(eq(tests.id, testId));
  const version = (await latestVersions(db, [testId])).get(testId);
  if (found === undefined || version === undefined) return null;
  const shown = (await shownOf(db, [version])).get(version.versionId);
  const taken = await timesTakenOf(db, [testId]);
  return shown === undefined ? null : adminTestOf(found, version, shown, taken.get(testId) ?? 0);
}
