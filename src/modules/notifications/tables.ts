import { sql } from "drizzle-orm";
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * A notification (spec, Data: Notification): the Student, its kind, title, text, where it points,
 * when it was written and when it was read. `once_key` keeps news that must come once (the
 * month's "started again", a reminder) from being written twice for the same Student. Used by no
 * other module (`solvix/module-boundaries`).
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
    link: text("link").notNull(),
    onceKey: text("once_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("notifications_student_idx").on(table.studentId, table.createdAt),
    index("notifications_unread_idx")
      .on(table.studentId)
      .where(sql`${table.readAt} is null`),
    uniqueIndex("notifications_once_idx").on(table.studentId, table.onceKey),
  ],
);
