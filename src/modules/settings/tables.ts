import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The Settings (spec, Data: Setting; ADR 0003): one row a key, its value as checked JSON, and
 * when and by whom it was last changed. Seeded once on first deploy; then owned by the admin area.
 */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  /** The Admin who last changed it; null for the starting value. */
  changedBy: uuid("changed_by"),
});

/**
 * Each Setting change, one line for each value that changed (story 241): what, the old and the
 * new value in words, who and when. The Admin's name is kept as it was. Rows are only added.
 */
export const settingChanges = pgTable(
  "setting_changes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    key: text("key").notNull(),
    what: text("what").notNull(),
    fromValue: text("from_value").notNull(),
    toValue: text("to_value").notNull(),
    adminId: uuid("admin_id").notNull(),
    adminName: text("admin_name").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
  },
  (table) => [index("setting_changes_at_idx").on(table.at)],
);
