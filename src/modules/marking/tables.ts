import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Marking module's tables (spec, Data: Marking; ADR 0006 and 0008). Used by no other module
 * (`solvix/module-boundaries`).
 */

/**
 * A Marking (glossary): the judging of one task of one Writing Module Mock's Attempt. Waiting
 * until marked; Marked once its markings gave its bands, while the Attempt's other tasks are
 * marked and the Writing band is compared with the Student's other bands; then Done, or Failed
 * after every try. It keeps the counted facts, the band given
 * for each Criterion and, at the detailed depth, what went well and wrong. A Result reads it.
 */
export const markings = pgTable(
  "markings",
  {
    id: uuid("id").primaryKey(),
    /** The Attempt (Attempts) and its Student (Accounts). */
    attemptId: uuid("attempt_id").notNull(),
    studentId: uuid("student_id").notNull(),
    /** The task's place in the Test, from 1, and which Criteria it is marked on (1 or 2). */
    place: smallint("place").notNull(),
    task: smallint("task").notNull(),
    /** From the entitlement copied into the Attempt: "bands", or "detailed" adding comments. */
    depth: text("depth").notNull(),
    state: text("state").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    /** How many times the job has tried it, and the last try's problem (its kind only). */
    tries: integer("tries").notNull().default(0),
    lastProblem: text("last_problem"),
    /** While a try runs, no other run takes it before this time. */
    claimedUntil: timestamp("claimed_until", { withTimezone: true }),
    /** What code counted in the answer (`CountedFacts`). */
    facts: jsonb("facts"),
    /** Each Criterion's band given, with the checklist's band and the limits (`CriterionBand`). */
    bands: jsonb("bands"),
    taskBand: real("task_band"),
    /** Why the band came from the floor rule without the AI Provider, when it did. */
    floor: text("floor"),
    /** At the detailed depth: what went well and wrong under each Criterion, with quotes. */
    comments: jsonb("comments"),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** Ticket 32: its first two markings were more than half a band apart on a Criterion. */
    disagreed: boolean("disagreed").notNull().default(false),
    /** Ticket 32: the bands compared when the Writing band was out of line (`OutOfLine`). */
    outOfLine: jsonb("out_of_line"),
    /** Ticket 32: a flagged Marking an Admin has read: kept, or its band changed; who and when. */
    readState: text("read_state"),
    readBy: uuid("read_by"),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("markings_attempt_place").on(table.attemptId, table.place),
    index("markings_state_idx").on(table.state, table.createdAt),
    check("markings_state", sql`${table.state} in ('waiting', 'marked', 'done', 'failed')`),
    check("markings_depth", sql`${table.depth} in ('bands', 'detailed')`),
    check("markings_task", sql`${table.task} in (1, 2)`),
    check("markings_place", sql`${table.place} >= 1`),
    check("markings_tries", sql`${table.tries} >= 0`),
    check(
      "markings_floor",
      sql`${table.floor} is null or ${table.floor} in ('nothing', 'few-words')`,
    ),
    check(
      "markings_done",
      sql`(${table.state} in ('marked', 'done')) = (${table.bands} is not null and ${table.taskBand} is not null)`,
    ),
    check(
      "markings_read",
      sql`${table.readState} is null or (${table.readState} in ('kept', 'changed') and ${table.readBy} is not null and ${table.readAt} is not null)`,
    ),
  ],
);

/**
 * One marking of a Marking (spec: each marking, first, second and when needed third): who marked
 * it (provider, pinned model, checklist version), its whole-answer judgement, the checklist's
 * answers, the bands they gave,
 * and its timings, so a complaint can be traced (story 248). The first and second are made for
 * every answer; a third when they disagree or the Writing band is out of line (ticket 32).
 */
export const markingRuns = pgTable(
  "marking_runs",
  {
    markingId: uuid("marking_id")
      .notNull()
      .references(() => markings.id, { onDelete: "cascade" }),
    /** 1 for the first marking, 2 for the second, 3 for a third. */
    ordinal: smallint("ordinal").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    checklistVersion: integer("checklist_version").notNull(),
    answers: jsonb("answers").notNull(),
    /**
     * The whole-answer judgement made before the checklist (checklist version 2 on; owner, 9
     * December 2026): each Criterion's band and reason. Null for a marking made before it.
     */
    overall: jsonb("overall"),
    bands: jsonb("bands").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    milliseconds: integer("milliseconds").notNull(),
    /** The try of the Marking this marking was made on. */
    try: integer("try").notNull(),
  },
  (table) => [
    uniqueIndex("marking_runs_marking_ordinal").on(table.markingId, table.ordinal),
    check("marking_runs_ordinal", sql`${table.ordinal} between 1 and 3`),
    check("marking_runs_milliseconds", sql`${table.milliseconds} >= 0`),
  ],
);

/**
 * The pace of calls to the AI Provider (the calls-a-minute Setting): one row, the earliest time
 * the next call may start. Each call takes the next slot under a row lock.
 */
export const markingPace = pgTable(
  "marking_pace",
  {
    id: smallint("id").primaryKey(),
    nextAt: timestamp("next_at", { withTimezone: true }).notNull(),
  },
  (table) => [check("marking_pace_one_row", sql`${table.id} = 1`)],
);

/**
 * A band an Admin changed on the AI Marking page (stories 134 and 252): the task's old and new
 * band, the reason the Student reads, who and when. The only change to a Result after it is
 * given (decision 112).
 */
export const markingBandChanges = pgTable(
  "marking_band_changes",
  {
    markingId: uuid("marking_id")
      .primaryKey()
      .references(() => markings.id, { onDelete: "cascade" }),
    oldBand: real("old_band").notNull(),
    newBand: real("new_band").notNull(),
    reason: text("reason").notNull(),
    adminId: uuid("admin_id").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("marking_band_changes_new", sql`${table.newBand} between 0 and 9`),
    check("marking_band_changes_old", sql`${table.oldBand} between 0 and 9`),
  ],
);

/**
 * The random sample of recent Markings drawn each day (story 251): the Attempts drawn on a day
 * (in Nepal time), for an Admin to read as they were marked.
 */
export const markingSamples = pgTable(
  "marking_samples",
  {
    day: text("day").notNull(),
    attemptId: uuid("attempt_id").notNull(),
    drawnAt: timestamp("drawn_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("marking_samples_day_attempt").on(table.day, table.attemptId)],
);
