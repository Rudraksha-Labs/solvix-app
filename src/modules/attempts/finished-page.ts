import { and, count, desc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import type { TestKind, TestModule } from "@/lib/test-format";

import { submittedFrom, type SubmittedAttempt } from "./finished-all";
import { attempts } from "./tables";

/**
 * One page of a Student's submitted Attempts of one Test Kind, newest first, optionally of one
 * Module (ticket 34; stories 137, 139 and 270): what the Results page lists in each box. Only the
 * page shown is read, with the number there are in all; another Student's are never read.
 */

export type FinishedPageInput = {
  readonly studentId: string;
  /** One Test Kind, or null for both (an Admin's view of a Student, ticket 40). */
  readonly kind: TestKind | null;
  /** One Module, or null for every Module. */
  readonly module: TestModule | null;
  readonly offset: number;
  readonly limit: number;
};

export type FinishedPage = {
  /** How many submitted Attempts match, on every page. */
  readonly total: number;
  readonly attempts: readonly SubmittedAttempt[];
};

function matching(input: FinishedPageInput): SQL | undefined {
  return and(
    eq(attempts.studentId, input.studentId),
    isNotNull(attempts.submittedAt),
    input.kind === null ? undefined : eq(attempts.kind, input.kind),
    input.module === null ? undefined : eq(attempts.module, input.module),
  );
}

export async function finishedAttemptsPage(
  db: Executor,
  input: FinishedPageInput,
): Promise<FinishedPage> {
  const where = matching(input);
  const [counted, rows] = await Promise.all([
    db.select({ total: count() }).from(attempts).where(where),
    db
      .select()
      .from(attempts)
      .where(where)
      .orderBy(desc(attempts.submittedAt), desc(attempts.startedAt), desc(attempts.id))
      .offset(Math.max(0, input.offset))
      .limit(Math.max(0, input.limit)),
  ]);
  return { total: counted[0]?.total ?? 0, attempts: await submittedFrom(db, rows) };
}

const idSchema = z.uuid();

/** How many submitted Attempts each of these Students has (the Students list, ticket 40). */
export async function submittedCounts(
  db: Executor,
  studentIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  const ids = studentIds.filter((id) => idSchema.safeParse(id).success);
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ studentId: attempts.studentId, total: count() })
    .from(attempts)
    .where(
      and(
        sql`${attempts.studentId} = any(${sql.param(ids)}::uuid[])`,
        isNotNull(attempts.submittedAt),
      ),
    )
    .groupBy(attempts.studentId);
  return new Map(rows.map((row) => [row.studentId, row.total]));
}
