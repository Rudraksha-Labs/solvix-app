import { and, eq } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { testOpenings, tests } from "./tables";

/**
 * "New" until opened (decision 184): the Question Bank keeps each Student's first opening of each
 * published Test. The Tests page reads them with the Student's Results to mark a Test "New".
 */

export type Opening = {
  readonly studentId: string;
  readonly testId: string;
  readonly at: Date;
};

/** The Student opened a Test's start page; answers whether this was the first time. */
export async function noteTestOpened(db: Executor, opening: Opening): Promise<boolean> {
  const [test] = await db
    .select({ id: tests.id })
    .from(tests)
    .where(and(eq(tests.id, opening.testId), eq(tests.state, "published")));
  if (test === undefined) return false;
  const added = await db
    .insert(testOpenings)
    .values({ studentId: opening.studentId, testId: test.id, openedAt: opening.at })
    .onConflictDoNothing()
    .returning({ testId: testOpenings.testId });
  return added.length > 0;
}

/** Every Test this Student has opened, by id. */
export async function openedTests(db: Executor, studentId: string): Promise<ReadonlySet<string>> {
  const rows = await db
    .select({ testId: testOpenings.testId })
    .from(testOpenings)
    .where(eq(testOpenings.studentId, studentId));
  return new Set(rows.map((row) => row.testId));
}
