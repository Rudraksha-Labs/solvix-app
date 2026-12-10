import { sql } from "drizzle-orm";
import {
  check,
  index,
  primaryKey,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Question Bank's tables (ticket 17; spec, Data). Used by no other module
 * (`solvix/module-boundaries`): others reach a Test through this module's interface.
 */

/**
 * A Test (glossary): one Module, one Test Kind, its title and its state. Its content is held by
 * its versions; the newest is the one an Admin edits and a Student starts.
 */
export const tests = pgTable(
  "tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    module: text("module").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    state: text("state").notNull(),
    /** The Admin who imported or made it (Accounts' user). */
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    /** When Students were first told it is ready (ticket 18): set once, on its first publishing. */
    announcedAt: timestamp("announced_at", { withTimezone: true }),
  },
  (table) => [
    index("tests_list_idx").on(table.createdAt),
    check("tests_module", sql`${table.module} in ('reading', 'listening', 'writing', 'speaking')`),
    check("tests_kind", sql`${table.kind} in ('express', 'module')`),
    check("tests_state", sql`${table.state} in ('draft', 'published', 'hidden')`),
  ],
);

/**
 * A Test Version (spec, Data): the content as the validated Standard Test Format. An Attempt
 * points at the version it was taken on. A version once taken is never changed: a change to its
 * content makes the next version (ticket 18).
 */
export const testVersions = pgTable(
  "test_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    content: jsonb("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    /** How many Attempts were started on this version (counted as each starts, ticket 18). */
    timesTaken: integer("times_taken").notNull().default(0),
  },
  (table) => [
    unique("test_versions_number").on(table.testId, table.number),
    check("test_versions_taken", sql`${table.timesTaken} >= 0`),
  ],
);

/**
 * A Media file (spec, Data): a picture or recording kept privately by the Files module, linked
 * to a Test Version by the name its content uses. Never an outside address.
 */
export const testMedia = pgTable(
  "test_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => testVersions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    /** The kept file (Files module). */
    fileId: uuid("file_id").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("test_media_name").on(table.versionId, table.name),
    check("test_media_kind", sql`${table.kind} in ('image', 'audio')`),
  ],
);

/**
 * The Import record (story 214): who uploaded, when, and what was accepted or refused. The
 * report holds the words shown to the Admin; nothing from an upload is ever run.
 */
export const testImports = pgTable(
  "test_imports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    importedBy: uuid("imported_by").notNull(),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull(),
    /** The name of the file chosen, as a label only. */
    sourceName: text("source_name").notNull(),
    accepted: integer("accepted").notNull(),
    drafts: integer("drafts").notNull(),
    refused: integer("refused").notNull(),
    report: jsonb("report").notNull(),
  },
  (table) => [index("test_imports_at_idx").on(table.importedAt)],
);

/**
 * What the last check of a Listening recording found (stories 220 and 233): a YouTube video by
 * its id, or a kept audio file by its file id. A YouTube video is checked when it is saved, when
 * an Admin asks and every day; an audio file passed its playable check when it was kept, so it
 * has a row only once the daily check has looked for it in the store. Only a clear answer is
 * written: an unreachable YouTube leaves the last one.
 */
export const recordingChecks = pgTable(
  "recording_checks",
  {
    source: text("source").notNull(),
    /** The YouTube video id, or the kept audio file's id. */
    ref: text("ref").notNull(),
    state: text("state").notNull(),
    /** Its length, when known. */
    seconds: integer("seconds"),
    /** For a YouTube video: unlisted or public, when known. */
    listed: text("listed"),
    /** Why it cannot be played, in words an Admin reads. */
    problem: text("problem"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "recording_checks_pk", columns: [table.source, table.ref] }),
    check("recording_checks_source", sql`${table.source} in ('youtube', 'audio')`),
    check("recording_checks_state", sql`${table.state} in ('plays', 'broken')`),
    check(
      "recording_checks_problem",
      sql`(${table.state} = 'broken') = (${table.problem} is not null)`,
    ),
    check("recording_checks_seconds", sql`coalesce(${table.seconds}, 0) >= 0`),
  ],
);

/**
 * An Admin's work on a Test in the entry form (ticket 29; story 223): kept as typed, even
 * unfinished, checked by the form's own schema. Whenever it is a whole value of the Standard Test
 * Format it is also the content of the Test's newest version (ADR 0009: only a value the format
 * accepts becomes a Test Version), so a Test made by hand has no version until then.
 */
export const testWork = pgTable("test_work", {
  testId: uuid("test_id")
    .primaryKey()
    .references(() => tests.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull(),
  savedBy: uuid("saved_by").notNull(),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull(),
});

/**
 * A picture or recording uploaded from the entry form (story 222): kept privately by the Files
 * module and named as the work names it. It is linked to the Test's version when the version is
 * written.
 */
export const testWorkMedia = pgTable(
  "test_work_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    fileId: uuid("file_id").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("test_work_media_name").on(table.testId, table.name),
    check("test_work_media_kind", sql`${table.kind} in ('image', 'audio')`),
  ],
);

/**
 * A Student's first opening of a Test's start page (decision 184): a Test is "New" to that
 * Student until then. One row per Student and Test, never changed; gone with the Test.
 */
export const testOpenings = pgTable(
  "test_openings",
  {
    /** The Student (Accounts' user). */
    studentId: uuid("student_id").notNull(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ name: "test_openings_pk", columns: [table.studentId, table.testId] })],
);
