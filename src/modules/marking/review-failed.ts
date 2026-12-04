import { asc, eq } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { attemptOf, LIST_MAX } from "./review";
import { markings } from "./tables";

/**
 * The Markings that failed after every try (ticket 32; story 249), for the AI Marking page, where
 * an Admin runs each one again.
 */

export type FailedMarking = {
  readonly markingId: string;
  readonly attemptId: string;
  readonly studentId: string;
  readonly title: string;
  readonly place: number;
  readonly tries: number;
  /** The last try's problem, by its kind only. */
  readonly problem: string | null;
  readonly failedAt: Date;
};

/** The Markings that failed after every try, oldest first, to run again (story 249). */
export async function failedMarkings(db: Executor): Promise<readonly FailedMarking[]> {
  const rows = await db
    .select()
    .from(markings)
    .where(eq(markings.state, "failed"))
    .orderBy(asc(markings.finishedAt))
    .limit(LIST_MAX);
  const failed = await Promise.all(
    rows.map(async (row) => {
      const attempt = await attemptOf(db, row);
      return {
        ...{ markingId: row.id, attemptId: row.attemptId, studentId: row.studentId },
        ...{ title: attempt?.title ?? "", place: row.place, tries: row.tries },
        ...{ problem: row.lastProblem, failedAt: row.finishedAt ?? row.createdAt },
      };
    }),
  );
  return failed;
}
