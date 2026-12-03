import { betterAuth, type Auth as BetterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins/email-otp";
import { eq } from "drizzle-orm";

import type { Database } from "@/lib/db";
import type { Logger } from "@/lib/logger";
import type { RateLimiter } from "@/lib/rate-limit";
import { SESSION_COOKIE_PREFIX } from "@/lib/security/login";

import { currentCorrelationId } from "./correlation";
import { credentials, sessions, users, verifications } from "./tables";

/**
 * Better Auth, set up for Solvix (spec: Accounts is built on Better Auth). It is called only from
 * the server, through Accounts: no HTTP address of its own is mounted, so the browser reaches
 * sign-up, log-in and codes only through Solvix's checked server actions.
 */

/** The confirmation and reset emails Accounts asks to be sent. */
export type AccountMail =
  | { readonly template: "confirm-code"; readonly data: { readonly code: string } }
  | { readonly template: "reset-code"; readonly data: { readonly code: string } }
  | { readonly template: "already-registered"; readonly data: Record<string, never> }
  | { readonly template: "admin-invite"; readonly data: { readonly code: string } };

/** The mail port: queue this email to this address, with the request's correlation id. */
export type AccountMailer = (
  to: string,
  message: AccountMail,
  correlationId: string,
) => Promise<void>;

export type AccountsDeps = {
  readonly db: Database;
  /** Signs the session cookies (SESSION_SECRET). */
  readonly secret: string;
  /** The site's own address (APP_URL). */
  readonly appUrl: string;
  readonly logger: Logger;
  readonly sendMail: AccountMailer;
  /** Counts tries by address and by account (ticket 07); PostgreSQL in the application. */
  readonly limiter: RateLimiter;
};

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const CODE_SECONDS = 30 * 60;
export const CODE_TRIES = 5;
export const COOKIE_PREFIX = SESSION_COOKIE_PREFIX;
const CODE_DIGITS = 6;

/** Better Auth's own log lines, without any email address that might be in them. */
function libraryLogger(logger: Logger): BetterAuthOptions["logger"] {
  return {
    level: "warn",
    log: (level, message) => {
      const line = `login library: ${message.replace(/\S+@\S+/g, "[email]")}`;
      const scoped = logger.withCorrelationId(currentCorrelationId());
      if (level === "error") scoped.error(line);
      else scoped.warn(line);
    },
  };
}

/** The email that carries a code: confirming an address, or resetting a password (ticket 07). */
function codeMail(type: string, code: string): AccountMail {
  if (type === "email-verification") return { template: "confirm-code", data: { code } };
  if (type === "forget-password") return { template: "reset-code", data: { code } };
  throw new Error("Only confirmation and reset codes are sent.");
}

function codePlugin(deps: AccountsDeps): ReturnType<typeof emailOTP> {
  return emailOTP({
    otpLength: CODE_DIGITS,
    expiresIn: CODE_SECONDS,
    allowedAttempts: CODE_TRIES,
    storeOTP: "hashed",
    sendVerificationOnSignUp: true,
    overrideDefaultEmailVerification: true,
    sendVerificationOTP: async ({ email, otp, type }) => {
      await deps.sendMail(email, codeMail(type, otp), currentCorrelationId());
    },
  });
}

/** A switched-off account gets no new session. */
async function isActive(db: Database, userId: string): Promise<boolean> {
  const [user] = await db.select({ active: users.active }).from(users).where(eq(users.id, userId));
  return user?.active === true;
}

const ADVANCED: BetterAuthOptions["advanced"] = {
  database: { generateId: "uuid" },
  useSecureCookies: true,
  cookiePrefix: COOKIE_PREFIX,
  defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
};

const USER_FIELDS = {
  modelName: "users",
  additionalFields: {
    // Never taken from the browser (input: false); an Admin is made by invitation (ticket 08).
    role: { type: "string", input: false, required: false, defaultValue: "student" },
    active: { type: "boolean", input: false, required: false, defaultValue: true },
  },
} satisfies BetterAuthOptions["user"];

function emailAndPassword(deps: AccountsDeps): BetterAuthOptions["emailAndPassword"] {
  return {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    // Never logged in by signing up, so a new address and a registered one look the same (story 8).
    autoSignIn: false,
    requireEmailVerification: false,
    // A reset ends every session of the account (story 13); Accounts then logs this browser in.
    revokeSessionsOnPasswordReset: true,
    onExistingUserSignUp: async ({ user }) => {
      const message = { template: "already-registered", data: {} } as const;
      await deps.sendMail(user.email, message, currentCorrelationId());
    },
  };
}

/** The options, with their types kept exact so the user's own fields are typed. */
function authOptions(deps: AccountsDeps) {
  return {
    appName: "Solvix",
    baseURL: deps.appUrl,
    secret: deps.secret,
    database: drizzleAdapter(deps.db, {
      provider: "pg",
      schema: { users, sessions, credentials, verifications },
    }),
    user: USER_FIELDS,
    session: { modelName: "sessions", expiresIn: SESSION_SECONDS, disableSessionRefresh: true },
    account: { modelName: "credentials" },
    verification: { modelName: "verifications" },
    emailAndPassword: emailAndPassword(deps),
    emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true },
    databaseHooks: {
      session: { create: { before: async (session) => isActive(deps.db, session.userId) } },
    },
    plugins: [codePlugin(deps)],
    advanced: ADVANCED,
    // Limits on tries are Solvix's own, by address and by account (limits.ts, ticket 07).
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: libraryLogger(deps.logger),
  } satisfies BetterAuthOptions;
}

export type Auth = BetterAuth<ReturnType<typeof authOptions>>;

export function createAuth(deps: AccountsDeps): Auth {
  return betterAuth(authOptions(deps));
}
