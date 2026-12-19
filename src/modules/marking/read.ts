import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Executor } from "@/lib/db";

import { writingBand, type CriterionIndex } from "./bands";
import type { CommentPoint } from "./provider/checklist";
import { markingBandChanges, markings } from "./tables";
import { factLines, floorWords } from "./words";

/**
 * A Writing Attempt's Marking as its Result shows it (stories 128 to 133 and 274): being
 * prepared, delayed (a try failed or every try did, or it has waited long), or ready with each
 * task's Criteria, their bands and counted facts in words and, at the detailed depth, what went
 * well and wrong with quotes. Null when the Attempt has no Marking.
 */

/** A Marking still waiting after this long is shown as taking longer than usual. */
const DELAYED_AFTER_MS = 10 * 60 * 1000;

export type CriterionMarking = {
  readonly name: string;
  readonly band: number;
  /** The counted facts in plain words, and any limit they put on the band. */
  readonly facts: readonly string[];
  /** At the detailed depth only; empty otherwise. */
  readonly wentWell: readonly CommentPoint[];
  readonly wentWrong: readonly CommentPoint[];
};

export type TaskMarking = {
  readonly place: number;
  /** The task's band: an Admin's change when there is one, otherwise the band given. */
  readonly band: number;
  /** Marked twice by the AI Provider; all a Student is told of the double marking (story 134). */
  readonly checked: boolean;
  /** An Admin's change of this band, with the reason the Student reads (story 134). */
  readonly change: {
    readonly from: number;
    readonly to: number;
    readonly reason: string;
    readonly at: Date;
  } | null;
  /** Why every Criterion has the floor's band, when it does. */
  readonly floor: string | null;
  readonly criteria: readonly CriterionMarking[];
};

export type MarkingView =
  | { readonly state: "preparing" | "delayed" }
  | {
      readonly state: "ready";
      readonly detailed: boolean;
      /** The Writing band: Task 2 counts twice as much as Task 1. */
      readonly band: number;
      readonly tasks: readonly TaskMarking[];
    };

const point = z.strictObject({ text: z.string(), quote: z.string() });
const capSchema = z.strictObject({
  reason: z.enum(["under-length", "paragraphs", "linking", "spelling", "variety", "sentences"]),
  band: z.number(),
});
const bandsSchema = z.array(
  z.strictObject({
    criterion: z.string(),
    band: z.number(),
    checklist: z.number(),
    /** The whole-answer judgement (checklist version 2 on). */
    overall: z.number().optional(),
    caps: z.array(capSchema),
  }),
);
const commentsSchema = z
  .array(
    z.strictObject({ criterion: z.string(), wentWell: z.array(point), wentWrong: z.array(point) }),
  )
  .nullable();
const factsSchema = z.strictObject({
  words: z.number(),
  minWords: z.number(),
  paragraphs: z.number(),
  sentences: z.number(),
  variety: z.number(),
  repeated: z.array(z.strictObject({ word: z.string(), times: z.number() })),
  linking: z.strictObject({ total: z.number(), different: z.number() }),
  spelling: z.strictObject({ count: z.number(), words: z.array(z.string()) }),
});
const floorSchema = z.enum(["nothing", "few-words"]).nullable();

type Row = typeof markings.$inferSelect;

const INDEXES: readonly CriterionIndex[] = [0, 1, 2, 3];

function criteriaOf(row: Row): readonly CriterionMarking[] {
  const facts = factsSchema.parse(row.facts);
  const comments = commentsSchema.parse(row.comments) ?? [];
  return bandsSchema.parse(row.bands).map((item, index) => {
    const said = comments.find((comment) => comment.criterion === item.criterion);
    return {
      ...{ name: item.criterion, band: item.band },
      facts: factLines(INDEXES[index] ?? 3, facts, item.caps),
      ...{ wentWell: said?.wentWell ?? [], wentWrong: said?.wentWrong ?? [] },
    };
  });
}

type Change = typeof markingBandChanges.$inferSelect;

function taskOf(row: Row, change: Change | undefined): TaskMarking {
  const floor = floorSchema.parse(row.floor);
  return {
    place: row.place,
    band: change?.newBand ?? row.taskBand ?? 0,
    checked: floor === null,
    change:
      change === undefined
        ? null
        : { from: change.oldBand, to: change.newBand, reason: change.reason, at: change.at },
    floor: floor === null ? null : floorWords(floor),
    criteria: criteriaOf(row),
  };
}

/** The Writing band from the task bands: Task 2 counts double; one task alone is its own band. */
function bandOf(rows: readonly Row[], tasks: readonly TaskMarking[]): number {
  const bandFor = (task: 1 | 2): number | null => {
    const index = rows.findIndex((row) => row.task === task);
    return tasks[index]?.band ?? null;
  };
  const one = bandFor(1);
  const two = bandFor(2);
  if (one !== null && two !== null) return writingBand(one, two);
  return one ?? two ?? 0;
}

async function changesOf(db: Executor, rows: readonly Row[]): Promise<readonly Change[]> {
  const ids = rows.map((row) => row.id);
  return db.select().from(markingBandChanges).where(inArray(markingBandChanges.markingId, ids));
}

function waitingState(rows: readonly Row[], at: Date): "preparing" | "delayed" {
  const late = rows.some(
    (row) =>
      row.state === "failed" ||
      row.lastProblem !== null ||
      at.getTime() - row.createdAt.getTime() > DELAYED_AFTER_MS,
  );
  return late ? "delayed" : "preparing";
}

export async function attemptMarking(
  db: Executor,
  attemptId: string,
  at: Date,
): Promise<MarkingView | null> {
  const rows = await db
    .select()
    .from(markings)
    .where(eq(markings.attemptId, attemptId))
    .orderBy(asc(markings.place));
  if (rows.length === 0) return null;
  if (!rows.every((row) => row.state === "done")) return { state: waitingState(rows, at) };
  const changes = await changesOf(db, rows);
  const tasks = rows.map((row) =>
    taskOf(
      row,
      changes.find((item) => item.markingId === row.id),
    ),
  );
  return {
    state: "ready",
    detailed: rows.some((row) => row.depth === "detailed"),
    band: bandOf(rows, tasks),
    tasks,
  };
}
