import { and, asc, eq, isNotNull, isNull, or, type SQL } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { attemptOf } from "./review";
import { markings } from "./tables";

/**
 * What the admin Overview reads from Marking (ticket 43; stories 180 and 181): how many Markings
 * failed after every try and how many flagged ones wait to be read, each with its oldest named by
 * Student and Test, so the Overview can say who is waiting longest.
 */

/** A Marking named by its Student and its Test's title. */
export type NamedMarking = { readonly studentId: string; readonly title: string };

export type MarkingFigures = {
  readonly failed: number;
  readonly flagged: number;
  readonly oldestFailed: NamedMarking | null;
  readonly oldestFlagged: NamedMarking | null;
};

const FAILED: SQL | undefined = eq(markings.state, "failed");

const FLAGGED_TO_READ: SQL | undefined = and(
  eq(markings.state, "done"),
  or(eq(markings.disagreed, true), isNotNull(markings.outOfLine)),
  isNull(markings.readState),
);

async function oldestOf(db: Executor, where: SQL | undefined): Promise<NamedMarking | null> {
  const [row] = await db
    .select()
    .from(markings)
    .where(where)
    .orderBy(asc(markings.finishedAt), asc(markings.id))
    .limit(1);
  if (row === undefined) return null;
  const attempt = await attemptOf(db, row);
  return { studentId: row.studentId, title: attempt?.title ?? "" };
}

/** The failed and flagged-to-read figures, with the oldest of each (stories 180 and 181). */
export async function markingFigures(db: Executor): Promise<MarkingFigures> {
  const [failed, flagged, oldestFailed, oldestFlagged] = await Promise.all([
    db.$count(markings, FAILED),
    db.$count(markings, FLAGGED_TO_READ),
    oldestOf(db, FAILED),
    oldestOf(db, FLAGGED_TO_READ),
  ]);
  return { failed, flagged, oldestFailed, oldestFlagged };
}
