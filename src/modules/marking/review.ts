import { and, asc, desc, eq, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";
import { WRITING_CRITERIA } from "@/lib/writing";
import { finishedAttempt } from "@/modules/attempts";

import { apartCriteria } from "./agreement";
import { taskBand } from "./bands";
import type { CriterionComment } from "./provider/checklist";
import { markingBandChanges, markingRuns, markings } from "./tables";

/**
 * Markings as the AI Marking page reads them (ticket 32; stories 248 to 252): the flagged ones to
 * read and those read, each with all its markings side by side, the band given and any change;
 * the failed ones. Admins only: the page asks the guard first. Never the Student's name: the page
 * asks Accounts for it.
 */

export const LIST_MAX = 50;
const READ_SHOWN = 20;

/** Why a Marking was flagged: its first two markings apart, or the Writing band out of line. */
export type Flags = {
  /** The Criteria more than half a band apart, with every marking's band; empty when none. */
  readonly disagreed: readonly { readonly criterion: string; readonly bands: readonly number[] }[];
  /** The bands compared, when the Writing band was 1.5 bands or more from them. */
  readonly outOfLine: {
    readonly writing: number;
    readonly reading: number | null;
    readonly listening: number | null;
  } | null;
};

export type BandChange = {
  readonly from: number;
  readonly to: number;
  readonly reason: string;
  readonly adminId: string;
  readonly at: Date;
};

export type Read = {
  readonly state: "kept" | "changed";
  readonly adminId: string;
  readonly at: Date;
};

export type MarkingRun = {
  readonly ordinal: number;
  readonly provider: string;
  readonly model: string;
  readonly checklistVersion: number;
  /** Each Criterion's band from this marking, in the Criteria's order. */
  readonly bands: readonly number[];
  readonly taskBand: number;
  readonly milliseconds: number;
};

export type MarkingSummary = Flags & {
  readonly markingId: string;
  readonly attemptId: string;
  readonly studentId: string;
  readonly title: string;
  readonly place: number;
  readonly task: 1 | 2;
  readonly markedAt: Date;
  /** The task band the Student was shown when the Marking finished. */
  readonly shown: number;
  /** The task band the Student sees now: an Admin's change, or the band shown. */
  readonly band: number;
  readonly read: Read | null;
};

export type MarkingToRead = MarkingSummary & {
  readonly depth: "bands" | "detailed";
  readonly criteria: readonly string[];
  readonly runs: readonly MarkingRun[];
  /** Each Criterion's band given. */
  readonly given: readonly number[];
  readonly change: BandChange | null;
  readonly taskText: string;
  readonly answer: string;
  /** At the detailed depth, what went well and wrong under each Criterion, as the Student saw. */
  readonly comments: readonly CriterionComment[];
  /** The Tier the entitlement copy was taken on (what the Result showed), and whether a Trial. */
  readonly tierRank: number;
  readonly trial: boolean;
};

type Row = typeof markings.$inferSelect;

const runBands = z.array(z.strictObject({ criterion: z.string(), band: z.number() }));
const givenSchema = z.array(
  z.strictObject({
    criterion: z.string(),
    band: z.number(),
    checklist: z.number(),
    /** The whole-answer judgement (checklist version 2 on). */
    overall: z.number().optional(),
    caps: z.array(z.strictObject({ reason: z.string(), band: z.number() })),
  }),
);
const outOfLineSchema = z
  .strictObject({
    writing: z.number(),
    reading: z.number().nullable(),
    listening: z.number().nullable(),
  })
  .nullable();
const readState = z.enum(["kept", "changed"]);
const point = z.strictObject({ text: z.string(), quote: z.string() });
const commentsSchema = z
  .array(
    z.strictObject({ criterion: z.string(), wentWell: z.array(point), wentWrong: z.array(point) }),
  )
  .nullable();
const depthSchema = z.enum(["bands", "detailed"]);
const taskSchema = z.union([z.literal(1), z.literal(2)]);

async function runsOf(db: Executor, ids: readonly string[]): Promise<Map<string, MarkingRun[]>> {
  const byMarking = new Map<string, MarkingRun[]>();
  if (ids.length === 0) return byMarking;
  const rows = await db
    .select()
    .from(markingRuns)
    .where(inArray(markingRuns.markingId, [...ids]))
    .orderBy(asc(markingRuns.ordinal));
  for (const row of rows) {
    const bands = runBands.parse(row.bands).map((item) => item.band);
    const run = { ...row, bands, taskBand: taskBand(bands) };
    byMarking.set(row.markingId, [...(byMarking.get(row.markingId) ?? []), run]);
  }
  return byMarking;
}

async function changesOf(db: Executor, ids: readonly string[]): Promise<Map<string, BandChange>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select()
    .from(markingBandChanges)
    .where(inArray(markingBandChanges.markingId, [...ids]));
  return new Map(
    rows.map((row) => [
      row.markingId,
      { from: row.oldBand, to: row.newBand, reason: row.reason, adminId: row.adminId, at: row.at },
    ]),
  );
}

function flagsOf(row: Row, runs: readonly MarkingRun[]): Flags {
  const task = taskSchema.parse(row.task);
  const disagreed = row.disagreed
    ? apartCriteria(
        WRITING_CRITERIA[task],
        runs.map((run) => run.bands),
      )
    : [];
  return { disagreed, outOfLine: outOfLineSchema.parse(row.outOfLine) };
}

function readOf(row: Row): Read | null {
  if (row.readState === null || row.readBy === null || row.readAt === null) return null;
  return { state: readState.parse(row.readState), adminId: row.readBy, at: row.readAt };
}

type Found = {
  readonly runs: Map<string, MarkingRun[]>;
  readonly changes: Map<string, BandChange>;
};

/** The Attempt a Marking belongs to, as an Admin reads it: the Test, the task and the answer. */
export type AttemptRead = {
  readonly title: string;
  readonly taskText: string;
  readonly answer: string;
  readonly tierRank: number;
  readonly trial: boolean;
};

export async function attemptOf(db: Executor, row: Row): Promise<AttemptRead | null> {
  const done = await finishedAttempt(db, row);
  if (done?.state !== "submitted" || done.test.module !== "writing") return null;
  const task = done.test.writing.tasks[row.place - 1];
  return {
    title: done.test.title,
    taskText: task?.text ?? "",
    answer: done.answers[row.place] ?? "",
    tierRank: done.copy.tierRank,
    trial: done.copy.trial,
  };
}

function summaryOf(row: Row, found: Found, title: string): MarkingSummary {
  const runs = found.runs.get(row.id) ?? [];
  const shown = row.taskBand ?? 0;
  return {
    ...{ markingId: row.id, attemptId: row.attemptId, studentId: row.studentId, title },
    ...{
      place: row.place,
      task: taskSchema.parse(row.task),
      markedAt: row.finishedAt ?? row.createdAt,
    },
    ...{ shown, band: found.changes.get(row.id)?.to ?? shown, read: readOf(row) },
    ...flagsOf(row, runs),
  };
}

async function toRead(db: Executor, row: Row, found: Found): Promise<MarkingToRead | null> {
  const attempt = await attemptOf(db, row);
  if (attempt === null) return null;
  const task = taskSchema.parse(row.task);
  return {
    ...summaryOf(row, found, attempt.title),
    ...{ depth: depthSchema.parse(row.depth), criteria: WRITING_CRITERIA[task] },
    ...{ runs: found.runs.get(row.id) ?? [], change: found.changes.get(row.id) ?? null },
    given: givenSchema.parse(row.bands ?? []).map((item) => item.band),
    ...{ taskText: attempt.taskText, answer: attempt.answer },
    ...{ tierRank: attempt.tierRank, trial: attempt.trial },
    comments: commentsSchema.parse(row.comments) ?? [],
  };
}

async function readRows(db: Executor, rows: readonly Row[]): Promise<readonly MarkingToRead[]> {
  const ids = rows.map((row) => row.id);
  const found = { runs: await runsOf(db, ids), changes: await changesOf(db, ids) };
  const read = await Promise.all(rows.map((row) => toRead(db, row, found)));
  return read.filter((item) => item !== null);
}

const FLAGGED: SQL | undefined = and(
  eq(markings.state, "done"),
  or(eq(markings.disagreed, true), isNotNull(markings.outOfLine)),
);

/**
 * The flagged Markings (story 250): those to read, newest first, and the last ones read (kept or
 * changed), newest read first. Each opens with all its markings side by side.
 */
export async function flaggedMarkings(db: Executor): Promise<{
  readonly toRead: readonly MarkingToRead[];
  readonly read: readonly MarkingToRead[];
}> {
  const open = await db
    .select()
    .from(markings)
    .where(and(FLAGGED, isNull(markings.readState)))
    .orderBy(desc(markings.finishedAt))
    .limit(LIST_MAX);
  const done = await db
    .select()
    .from(markings)
    .where(and(FLAGGED, isNotNull(markings.readState)))
    .orderBy(desc(markings.readAt))
    .limit(READ_SHOWN);
  return { toRead: await readRows(db, open), read: await readRows(db, done) };
}

/** One Marking to read, by its id; null when there is none. */
export async function markingToRead(
  db: Executor,
  markingId: string,
): Promise<MarkingToRead | null> {
  const rows = await db.select().from(markings).where(eq(markings.id, markingId));
  const [read] = await readRows(db, rows);
  return read ?? null;
}

/** The Markings of these Attempts, by Attempt and task, to read as they were marked (story 251). */
export async function attemptsToRead(
  db: Executor,
  attemptIds: readonly string[],
): Promise<readonly MarkingToRead[]> {
  if (attemptIds.length === 0) return [];
  const rows = await db
    .select()
    .from(markings)
    .where(and(inArray(markings.attemptId, [...attemptIds]), eq(markings.state, "done")))
    .orderBy(asc(markings.place));
  return readRows(db, rows);
}
