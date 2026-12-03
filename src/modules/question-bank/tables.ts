import { sql } from "drizzle-orm";
import {
  check,
  index,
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
