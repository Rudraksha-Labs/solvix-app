import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The Admin action record (spec, Data: Admin action; TRD: id, admin, subject, what, reason,
 * when): who did what to which Student or record, when and why. Rows are only ever added.
 */
export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The Admin who acted. Users are never deleted, so this always names someone. */
    adminId: uuid("admin_id").notNull(),
    /** What kind of record it was done to: an admin, an invite, a student, a request, … */
    subject: text("subject").notNull(),
    subjectId: uuid("subject_id"),
    what: text("what").notNull(),
    reason: text("reason"),
    at: timestamp("at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("admin_actions_subject_idx").on(table.subject, table.subjectId),
    index("admin_actions_admin_idx").on(table.adminId),
  ],
);
