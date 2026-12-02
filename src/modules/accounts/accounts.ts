import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { confirmForm, logInForm, signUpForm } from "@/lib/forms/accounts";

import { createAuth, type Auth, type AccountsDeps } from "./auth";
import { withCorrelationId } from "./correlation";
import { keepCookies, withCookies, type RequestContext } from "./cookies";
import { users } from "./tables";

/**
 * The Accounts module's interface for ticket 06: sign up, confirm the email with its code, send
 * the code again, log in, log out, and who is this request. Every input is checked again here
 * with the forms' schemas; a refusal never says whether an address has an account (story 8).
 */

export type Role = "student" | "admin";

export type AccountUser = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
  /** The email has been confirmed with its code. */
  readonly confirmed: boolean;
};

export type SignUpResult = { readonly ok: true; readonly email: string } | { readonly ok: false };
export type CodeResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: "wrong" | "expired" | "too-many" };
export type LogInResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: "no-match" };

export type Accounts = {
  readonly signUp: (input: unknown, context: RequestContext) => Promise<SignUpResult>;
  readonly sendCodeAgain: (email: string, context: RequestContext) => Promise<void>;
  readonly confirmEmail: (input: unknown, context: RequestContext) => Promise<CodeResult>;
  readonly logIn: (input: unknown, context: RequestContext) => Promise<LogInResult>;
  readonly logOut: (context: RequestContext) => Promise<void>;
  readonly currentUser: (context: RequestContext) => Promise<AccountUser | null>;
};

const sessionUserSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["student", "admin"]),
  confirmed: z.boolean(),
  active: z.literal(true),
});

const CODE_ERRORS: Readonly<Record<string, "expired" | "too-many">> = {
  OTP_EXPIRED: "expired",
  TOO_MANY_ATTEMPTS: "too-many",
};

function codeError(error: unknown): CodeResult {
  if (!(error instanceof APIError)) throw error;
  return { ok: false, reason: CODE_ERRORS[error.body?.code ?? ""] ?? "wrong" };
}

async function signUp(auth: Auth, input: unknown, context: RequestContext): Promise<SignUpResult> {
  const checked = signUpForm.check(input);
  if (!checked.ok) return { ok: false };
  await auth.api.signUpEmail({ body: checked.data, headers: context.headers });
  return { ok: true, email: checked.data.email };
}

async function confirmEmail(
  auth: Auth,
  input: unknown,
  context: RequestContext,
): Promise<CodeResult> {
  const checked = confirmForm.schema.extend({ email: z.email() }).safeParse(input);
  if (!checked.success) return { ok: false, reason: "wrong" };
  try {
    const answer = await auth.api.verifyEmailOTP({
      body: { email: checked.data.email, otp: checked.data.code },
      headers: withCookies(context),
      returnHeaders: true,
    });
    keepCookies(context.cookies, answer.headers);
    return { ok: true };
  } catch (error) {
    return codeError(error);
  }
}

async function logIn(auth: Auth, input: unknown, context: RequestContext): Promise<LogInResult> {
  const checked = logInForm.check(input);
  if (!checked.ok) return { ok: false, reason: "no-match" };
  const { email, password } = checked.data;
  try {
    const answer = await auth.api.signInEmail({
      body: { email, password, rememberMe: true },
      headers: context.headers,
      returnHeaders: true,
    });
    keepCookies(context.cookies, answer.headers);
    return { ok: true };
  } catch (error) {
    if (error instanceof APIError) return { ok: false, reason: "no-match" };
    throw error;
  }
}

type SessionUser = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>["user"];

/** The logged-in user as Solvix sees it; a switched-off account counts as no login. */
function accountUser(user: SessionUser): AccountUser | null {
  const checked = sessionUserSchema.safeParse({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    confirmed: user.emailVerified,
    active: user.active,
  });
  if (!checked.success) return null;
  return {
    id: checked.data.id,
    name: checked.data.name,
    email: checked.data.email,
    role: checked.data.role,
    confirmed: checked.data.confirmed,
  };
}

async function currentUser(auth: Auth, context: RequestContext): Promise<AccountUser | null> {
  const found = await auth.api.getSession({
    headers: withCookies(context),
    query: { disableRefresh: true },
  });
  return found === null ? null : accountUser(found.user);
}

async function sendCodeAgain(deps: AccountsDeps, auth: Auth, email: string): Promise<void> {
  const address = z.email().safeParse(email.trim().toLowerCase());
  if (!address.success) return;
  const waiting = and(eq(users.email, address.data), eq(users.emailVerified, false));
  const [user] = await deps.db.select({ id: users.id }).from(users).where(waiting);
  if (user === undefined) return;
  await auth.api.sendVerificationOTP({ body: { email: address.data, type: "email-verification" } });
}

async function logOut(auth: Auth, context: RequestContext): Promise<void> {
  const answer = await auth.api.signOut({ headers: withCookies(context), returnHeaders: true });
  keepCookies(context.cookies, answer.headers);
}

export function createAccounts(deps: AccountsDeps): Accounts {
  const auth = createAuth(deps);
  const traced =
    <A extends unknown[], R>(run: (...args: A) => Promise<R>) =>
    (context: RequestContext, ...args: A): Promise<R> =>
      withCorrelationId(context.correlationId, () => run(...args));
  return {
    signUp: (input, context) => traced(() => signUp(auth, input, context))(context),
    sendCodeAgain: (email, context) => traced(() => sendCodeAgain(deps, auth, email))(context),
    confirmEmail: (input, context) => traced(() => confirmEmail(auth, input, context))(context),
    logIn: (input, context) => traced(() => logIn(auth, input, context))(context),
    logOut: (context) => traced(() => logOut(auth, context))(context),
    currentUser: (context) => currentUser(auth, context),
  };
}

/** The check Attempts calls before a test starts (story 6): a confirmed email first. */
export function mayStartTests(
  user: Pick<AccountUser, "confirmed">,
): { readonly ok: true } | { readonly ok: false; readonly reason: "confirm-email" } {
  return user.confirmed ? { ok: true } : { ok: false, reason: "confirm-email" };
}
