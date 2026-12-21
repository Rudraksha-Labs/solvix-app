import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Attempts module's tables (spec, Data: Attempt; ADR 0004). Used by no other module
 * (`solvix/module-boundaries`): the Attempts module is the only writer of answers.
 */

/**
 * An Attempt (glossary): one Student taking one Test Version once. The deadline is worked out
 * from the start and the length only, on the server. It is in progress until submitted, by the
 * Student or by the clock. The entitlement copy, taken at the start, is what its Result includes.
 */
export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey(),
    /** The Student (Accounts' user); users are never deleted. */
    studentId: uuid("student_id").notNull(),
    /** The Test and the version it was taken on (Question Bank). */
    testId: uuid("test_id").notNull(),
    versionId: uuid("version_id").notNull(),
    module: text("module").notNull(),
    kind: text("kind").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    /** The length of the timer, in seconds. */
    seconds: integer("seconds").notNull(),
    deadline: timestamp("deadline", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    /** Who submitted it: the Student, or the clock at zero (by the page or the sweep). */
    submittedBy: text("submitted_by"),
    /** The entitlement copied at the start (Entitlements' `entitlementCopy`). */
    entitlement: jsonb("entitlement").notNull(),
    /**
     * The Module's band table as it was at the start, kept only when the copy includes the Band
     * Score on a Module Mock (ticket 23), so a later change to the Setting never changes a Result.
     */
    bandTable: jsonb("band_table"),
    /**
     * Listening (ticket 25; ADR 0005): when the Student pressed "Start the recording", which is
     * when the timer starts; null before, and for every other Module.
     */
    recordingStartedAt: timestamp("recording_started_at", { withTimezone: true }),
    /** The furthest place in the recording reported so far: its part (from 0) and second. */
    recordingPart: integer("recording_part"),
    recordingSeconds: doublePrecision("recording_seconds"),
    /** When the last part ended; the checking time runs from here. */
    recordingEndedAt: timestamp("recording_ended_at", { withTimezone: true }),
    /**
     * A part the browser would not start waits for a press (decision 246): when it started by
     * the clock, while it waits; null when nothing waits. The clock waits with it, a minute at
     * most, and once for each part: the last part held.
     */
    recordingHeldAt: timestamp("recording_held_at", { withTimezone: true }),
    recordingHeldPart: integer("recording_held_part"),
  },
  (table) => [
    // A Student has at most one Attempt in progress (story 80; ADR 0004).
    uniqueIndex("attempts_one_in_progress")
      .on(table.studentId)
      .where(sql`${table.submittedAt} is null`),
    index("attempts_student_idx").on(table.studentId, table.startedAt),
    index("attempts_due_idx")
      .on(table.deadline)
      .where(sql`${table.submittedAt} is null`),
    check("attempts_seconds", sql`${table.seconds} > 0`),
    check("attempts_kind", sql`${table.kind} in ('express', 'module')`),
    check(
      "attempts_submitted",
      sql`(${table.submittedAt} is null) = (${table.submittedBy} is null)`,
    ),
    check("attempts_submitted_by", sql`${table.submittedBy} in ('student', 'clock')`),
    check(
      "attempts_recording_place",
      sql`(${table.recordingPart} is null) = (${table.recordingSeconds} is null) and coalesce(${table.recordingPart}, 0) >= 0 and coalesce(${table.recordingSeconds}, 0) >= 0`,
    ),
  ],
);

/**
 * One answer of an Attempt, by question number, saved as it is given (story 74). A Writing
 * Attempt's text for each task is kept here too, under the task's place in the Test (ticket 27):
 * the column takes up to 20,000 characters (`WRITING_MAX`); the Attempts module keeps any other
 * answer to 200 (`ANSWER_MAX`).
 */
export const attemptAnswers = pgTable(
  "attempt_answers",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    value: text("value").notNull(),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "attempt_answers_pk", columns: [table.attemptId, table.number] }),
    check("attempt_answers_value", sql`char_length(${table.value}) between 1 and 20000`),
  ],
);
