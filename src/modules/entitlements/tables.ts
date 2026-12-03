import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { MOCK_KINDS } from "@/lib/forms/settings";

/**
 * The Entitlements module's tables (spec, Data: Allowance grant; TRD: Attempt, month counted).
 * Used by no other module (`solvix/module-boundaries`). A month is the calendar month in Nepal
 * time, kept as "2026-12" (story 55).
 */

/** The kinds of mock a Monthly Allowance counts. */
export const mockKind = pgEnum("mock_kind", MOCK_KINDS);

/**
 * Extra mocks an Admin gave a Student for one month, with a reason (ticket 40 gives them from
 * the Students page). Added to the Tier's allowance for that month only.
 */
export const allowanceGrants = pgTable(
  "allowance_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The Student (Accounts' user); users are never deleted. */
    studentId: uuid("student_id").notNull(),
    month: text("month").notNull(),
    kind: mockKind("kind").notNull(),
    amount: integer("amount").notNull(),
    adminId: uuid("admin_id").notNull(),
    reason: text("reason").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("allowance_grants_student_month_idx").on(table.studentId, table.month),
    check("allowance_grants_amount", sql`${table.amount} > 0`),
    check("allowance_grants_month_shape", sql`${table.month} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
);

/**
 * One use of the Monthly Allowance (story 54): a mock counted when it was started, in the same
 * transaction as the Attempt (ticket 19), for the month it was started in. One use an Attempt.
 */
export const allowanceUses = pgTable(
  "allowance_uses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id").notNull(),
    month: text("month").notNull(),
    kind: mockKind("kind").notNull(),
    attemptId: uuid("attempt_id").notNull().unique("allowance_uses_attempt_key"),
    at: timestamp("at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("allowance_uses_student_month_idx").on(table.studentId, table.month),
    check("allowance_uses_month_shape", sql`${table.month} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
);
