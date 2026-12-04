import { asc, eq, sql } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { publishProblems, sizeWords, type TestKind, type TestModule } from "@/lib/test-format";

import { latestVersions, mediaNames, type Latest } from "./reads";
import { tests } from "./tables";
import { liveVersion } from "./versions";

/**
 * The published Tests as a Student's Tests page lists them (ticket 24; stories 63 and 69), in the
 * Question Bank's order: first published first. Only published Tests, each as its newest
 * complete version shows it (its title, length and size), so a Draft, a Hidden Test or a change
 * not finished yet never shows. No answers are in it.
 */
export type ListedTest = {
  readonly id: string;
  readonly title: string;
  readonly module: TestModule;
  readonly kind: TestKind;
  readonly minutes: number;
  /** "40 questions", "2 tasks". */
  readonly size: string;
};

/** The version Students take: the newest when complete, else the newest complete one. */
async function shownVersion(
  db: Executor,
  testId: string,
  newest: Latest | undefined,
  present: ReadonlySet<string> | undefined,
): Promise<Latest | null> {
  if (newest !== undefined && publishProblems(newest.test, present ?? new Set()).length === 0)
    return newest;
  return liveVersion(db, testId);
}

export async function publishedTests(db: Executor): Promise<readonly ListedTest[]> {
  const rows = await db
    .select({ id: tests.id })
    .from(tests)
    .where(eq(tests.state, "published"))
    .orderBy(sql`${tests.announcedAt} asc nulls last`, asc(tests.createdAt), asc(tests.id));
  const ids = rows.map((row) => row.id);
  const latest = await latestVersions(db, ids);
  const names = await mediaNames(
    db,
    [...latest.values()].map((item) => item.versionId),
  );
  const shown = await Promise.all(
    ids.map(async (id) => {
      const newest = latest.get(id);
      return {
        id,
        version: await shownVersion(db, id, newest, names.get(newest?.versionId ?? "")),
      };
    }),
  );
  return shown.flatMap(({ id, version }) => (version === null ? [] : [{ id, ...listed(version) }]));
}

function listed({ test }: Latest): Omit<ListedTest, "id"> {
  const { title, module, kind, minutes } = test;
  return { title, module, kind, minutes, size: sizeWords(test) };
}
