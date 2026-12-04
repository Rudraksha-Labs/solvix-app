import { asc, eq, sql } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { sizeWords, type TestKind, type TestModule } from "@/lib/test-format";

import type { Latest } from "./reads";
import { tests } from "./tables";
import { liveVersion } from "./versions";

/**
 * The published Tests as a Student's Tests page lists them (ticket 24; stories 63 and 69), in the
 * Question Bank's order: first published first. Only published Tests, each as its newest
 * complete version shows it (its title, length and size), so a Draft, a Hidden Test or a change
 * not finished yet never shows, nor a version whose recording was found broken (ticket 26). No
 * answers are in it.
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

export async function publishedTests(db: Executor): Promise<readonly ListedTest[]> {
  const rows = await db
    .select({ id: tests.id })
    .from(tests)
    .where(eq(tests.state, "published"))
    .orderBy(sql`${tests.announcedAt} asc nulls last`, asc(tests.createdAt), asc(tests.id));
  const shown = await Promise.all(
    rows.map(async ({ id }) => ({ id, version: await liveVersion(db, id) })),
  );
  return shown.flatMap(({ id, version }) => (version === null ? [] : [{ id, ...listed(version) }]));
}

function listed({ test }: Latest): Omit<ListedTest, "id"> {
  const { title, module, kind, minutes } = test;
  return { title, module, kind, minutes, size: sizeWords(test) };
}
