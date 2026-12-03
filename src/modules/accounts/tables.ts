import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The Accounts module's tables (TRD, Data: User; sessions and credentials are Better Auth's).
 * Better Auth reads and writes them through its Drizzle adapter, by these field names. Used by no
 * other module (`solvix/module-boundaries`).
 */

export const role = pgEnum("role", ["student", "admin"]);

/** The light or dark theme a Student chose (story 22); none means the device's setting. */
export const theme = pgEnum("theme", ["light", "dark"]);

/**
 * A Student or an Admin, never both (spec, Data). A Student also has a Goal, the choice of theme
 * and animations, and their one optional email (ticket 12).
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Kept in lower case; unique. */
  email: text("email").notNull().unique(),
  /** The email has been confirmed with its code (story 5). */
  emailVerified: boolean("email_confirmed").notNull().default(false),
  image: text("image"),
  role: role("role").notNull().default("student"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  /** The Goal (story 18): a target band in half steps and an exam date, both optional. */
  goalTargetBand: real("goal_target_band"),
  goalExamDate: date("goal_exam_date", { mode: "string" }),
  /** Appearance (story 22): no theme follows the device; animations are on until switched off. */
  theme: theme("theme"),
  animations: boolean("animations").notNull().default(true),
  /** The one optional email (story 23, decision 112): new Tests, off until turned on. */
  emailNewTests: boolean("email_new_tests").notNull().default(false),
  /**
   * When the Partner Code pop-up was shown (story 3, decision 120): it is shown once, on a new
   * Student's first arrival in the app, and never again.
   */
  partnerCodeAskedAt: timestamp("partner_code_asked_at", { withTimezone: true }),
});

/** One row per logged-in device; the cookie holds the signed token. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

/** How a user logs in: for Solvix, only the email and a hashed password ("credential"). */
export const credentials = pgTable(
  "credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Hashed by Better Auth (scrypt); never the password itself. */
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("credentials_user_id_idx").on(table.userId)],
);

/** Codes waiting to be used: the confirmation code is kept hashed, with its tries (story 5). */
export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/**
 * An Admin invited by email who has not joined yet (story 176). The one-time code is kept only
 * as a keyed hash; sending it again replaces it. Joining or cancelling deletes the row.
 */
export const adminInvites = pgTable("admin_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Kept in lower case; unique. */
  email: text("email").notNull().unique(),
  codeHash: text("code_hash").notNull(),
  codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }).notNull(),
  /** Wrong codes left before the code stops working. */
  triesLeft: integer("tries_left").notNull(),
  invitedBy: uuid("invited_by")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});
