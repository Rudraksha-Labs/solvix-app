import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Consultancies module's tables (spec, Data: Consultancy and its one Partner Code;
 * Consultancy Link). Used by no other module (`solvix/module-boundaries`).
 */

/** A Consultancy Link's state (spec, Data): it waits, then an Admin approves or rejects it. */
export const linkState = pgEnum("consultancy_link_state", ["waiting", "approved", "rejected"]);

/**
 * A Consultancy and its one Partner Code (stories 193 to 195). The code is kept in capitals and
 * checked to be 6 to 12 letters and digits, so "unique" is unique ignoring case.
 */
export const consultancies = pgTable(
  "consultancies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    contactPerson: text("contact_person").notNull(),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    /** Seen by Admins only. */
    note: text("note").notNull().default(""),
    partnerCode: text("partner_code").notNull().unique("consultancies_partner_code_key"),
    /** Off stops new Students using the code; Students already linked stay linked. */
    codeActive: boolean("code_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("consultancies_partner_code_shape", sql`${table.partnerCode} ~ '^[A-Z0-9]{6,12}$'`),
  ],
);

/**
 * A Student's Consultancy Link (spec, Data): the Student, the Consultancy, the code they
 * entered, its state, when they asked, and who decided, when and why (ticket 15 decides). At most
 * one Waiting or Approved link per Student, enforced here; a rejected link lets them ask again.
 */
export const consultancyLinks = pgTable(
  "consultancy_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The Student (Accounts' user); users are never deleted. */
    studentId: uuid("student_id").notNull(),
    consultancyId: uuid("consultancy_id")
      .notNull()
      .references(() => consultancies.id),
    codeEntered: text("code_entered").notNull(),
    state: linkState("state").notNull().default("waiting"),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** Why a link was rejected: the Student reads it in Settings. */
    reason: text("reason"),
  },
  (table) => [
    uniqueIndex("consultancy_links_one_open_idx")
      .on(table.studentId)
      .where(sql`${table.state} in ('waiting', 'approved')`),
    index("consultancy_links_consultancy_idx").on(table.consultancyId, table.askedAt),
    index("consultancy_links_state_idx").on(table.state, table.askedAt),
  ],
);
