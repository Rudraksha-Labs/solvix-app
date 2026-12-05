import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The Support module's tables (spec, Data: Support ticket and Ticket message; decision 129). Used
 * by no other module (`solvix/module-boundaries`). A ticket is never deleted; every reply and
 * change of status is a message, so the conversation is the ticket's history.
 */

/**
 * A Support Ticket: its number shown to people (ST-1001 onwards), the Student, what it is about,
 * its status, where it was sent from (the page, the Test and Test Version and the question where
 * the server found them to be the Student's own, the browser and screen width), the screenshot,
 * and once resolved who resolved it (a Student or an Admin), when and the note. Its first line of
 * what happened is its title.
 */
export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull().unique().generatedAlwaysAsIdentity({ startWith: 1001 }),
    studentId: uuid("student_id").notNull(),
    subject: text("subject").notNull(),
    status: text("status").notNull(),
    title: text("title").notNull(),
    page: text("page").notNull(),
    testId: uuid("test_id"),
    testVersionId: uuid("test_version_id"),
    testTitle: text("test_title"),
    question: integer("question"),
    browser: text("browser").notNull(),
    width: integer("width").notNull(),
    screenshotFileId: uuid("screenshot_file_id"),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    resolvedById: uuid("resolved_by_id"),
    resolvedByRole: text("resolved_by_role"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedNote: text("resolved_note"),
  },
  (table) => [
    index("support_tickets_student_idx").on(table.studentId, table.openedAt),
    index("support_tickets_status_idx").on(table.status, table.openedAt),
  ],
);

/**
 * A Ticket message: the Student's message, an Admin's reply, or an event (a change of status),
 * with who (the person's id and role: which Admin is kept, shown on the admin side only), the
 * text (empty for an event), when, and when the Student read it.
 */
export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTickets.id),
    kind: text("kind").notNull(),
    event: text("event"),
    byId: uuid("by_id").notNull(),
    byRole: text("by_role").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    readByStudentAt: timestamp("read_by_student_at", { withTimezone: true }),
  },
  (table) => [index("ticket_messages_ticket_idx").on(table.ticketId, table.createdAt)],
);
