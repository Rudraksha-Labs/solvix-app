import { index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const mailState = pgEnum("mail_state", ["waiting", "sent", "failed"]);

/**
 * One row per email Solvix tried to send (story 259; TRD, Data): its template, address, state
 * and tries. Never its body.
 */
export const mailRecords = pgTable(
  "mail_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    template: text("template").notNull(),
    to: text("to").notNull(),
    state: mailState("state").notNull().default("waiting"),
    tries: integer("tries").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("mail_records_state_idx").on(table.state)],
);
