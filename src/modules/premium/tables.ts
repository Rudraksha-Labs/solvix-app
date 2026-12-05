import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Premium module's tables (spec, Data: Premium Period and Trial). Used by no other module
 * (`solvix/module-boundaries`). A Student's Tier at a moment is read from these dates, so no job
 * is needed for a Student to be on Basic after an end (spec, Tiers, Premium and the Trial).
 */

/**
 * A Premium Period (spec, Data): the Student, the paid Tier by rank (1 or 2, DS-9), when it runs,
 * who created it, the Premium Request it came from if any or the Admin's note (ticket 38), when
 * and why it was ended early, and when its Student was told it is ending and has ended (ticket 39). It covers a moment from its start up to its end, or up to when it was ended early.
 */
export const premiumPeriods = pgTable(
  "premium_periods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The Student (Accounts' user); users are never deleted. */
    studentId: uuid("student_id").notNull(),
    tierRank: smallint("tier_rank").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** The Admin who created it. */
    createdBy: uuid("created_by").notNull(),
    requestId: uuid("request_id"),
    /** Why an Admin turned it on without a request (story 185; ticket 38). */
    note: text("note"),
    endedEarlyAt: timestamp("ended_early_at", { withTimezone: true }),
    endedEarlyReason: text("ended_early_reason"),
    /** When the job told the Student it ends in three days (once per end; ticket 39). */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    /** When the job saw that it had ended and emailed the Student (once; ticket 39). */
    endNoticedAt: timestamp("end_noticed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("premium_periods_student_idx").on(table.studentId, table.startsAt),
    index("premium_periods_end_unnoticed_idx")
      .on(table.endsAt)
      .where(sql`${table.endNoticedAt} is null`),
    check("premium_periods_paid_tier", sql`${table.tierRank} in (1, 2)`),
    check("premium_periods_order", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

/**
 * A Trial (spec, Data): the Student, the Trial's Tier by rank as it was when it began, when it
 * runs, the Consultancy Link it came from, or the Admin who started it by hand with a reason
 * (tickets 15 and 40), and when and why it was ended early. A Student has at most one Trial ever.
 */
export const trials = pgTable(
  "trials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id").notNull().unique("trials_student_key"),
    tierRank: smallint("tier_rank").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    consultancyLinkId: uuid("consultancy_link_id"),
    startedBy: uuid("started_by"),
    reason: text("reason"),
    endedEarlyAt: timestamp("ended_early_at", { withTimezone: true }),
    endedEarlyReason: text("ended_early_reason"),
    /** When the daily job told the Student it ended (once; ticket 15). */
    endNoticedAt: timestamp("end_noticed_at", { withTimezone: true }),
    /** When the Student saw the line on Home saying it ended (shown once, story 29). */
    endSeenAt: timestamp("end_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("trials_consultancy_link_idx").on(table.consultancyLinkId),
    index("trials_end_unnoticed_idx")
      .on(table.endsAt)
      .where(sql`${table.endNoticedAt} is null`),
    check("trials_paid_tier", sql`${table.tierRank} in (1, 2)`),
    check("trials_order", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

/**
 * A Premium Request (spec, Data; ticket 37; ADR 0007): the Student, its kind (new, renewal or
 * upgrade), the paid Tier asked for by rank, the amount asked in whole rupees (the Tier's price,
 * or for an upgrade the difference; null while no price is set in Settings), the proof of payment
 * (a private file kept by Files), the Student's note, its state, and who decided it, when and why
 * (ticket 38), and when the Student saw the banner for the decision. A Student has at most one
 * request waiting, kept by the database.
 */
export const premiumRequests = pgTable(
  "premium_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id").notNull(),
    kind: text("kind", { enum: ["new", "renewal", "upgrade"] }).notNull(),
    tierRank: smallint("tier_rank").notNull(),
    amount: integer("amount"),
    proofFileId: uuid("proof_file_id").notNull(),
    note: text("note"),
    state: text("state", { enum: ["waiting", "approved", "rejected", "cancelled"] })
      .notNull()
      .default("waiting"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    reason: text("reason"),
    bannerSeenAt: timestamp("banner_seen_at", { withTimezone: true }),
  },
  (table) => [
    index("premium_requests_student_idx").on(table.studentId, table.sentAt),
    index("premium_requests_waiting_idx")
      .on(table.sentAt)
      .where(sql`${table.state} = 'waiting'`),
    uniqueIndex("premium_requests_one_waiting")
      .on(table.studentId)
      .where(sql`${table.state} = 'waiting'`),
    check("premium_requests_paid_tier", sql`${table.tierRank} in (1, 2)`),
    check("premium_requests_amount", sql`${table.amount} is null or ${table.amount} >= 0`),
    check("premium_requests_kind", sql`${table.kind} in ('new', 'renewal', 'upgrade')`),
    check(
      "premium_requests_state",
      sql`${table.state} in ('waiting', 'approved', 'rejected', 'cancelled')`,
    ),
    check(
      "premium_requests_upgrade_to_higher",
      sql`${table.kind} <> 'upgrade' or ${table.tierRank} = 2`,
    ),
  ],
);
