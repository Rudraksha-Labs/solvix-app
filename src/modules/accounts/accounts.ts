import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { confirmForm, emailField, logInForm, signUpForm } from "@/lib/forms/accounts";

import type { AdminCall } from "./acting-admin";
import { deactivateAdmin, listAdmins, reactivateAdmin, type AdminList } from "./admins";
import { createAuth, type Auth, type AccountsDeps } from "./auth";
import { withCorrelationId } from "./correlation";
import {
  changePassword,
  devices,
  logOutOtherDevices,
  type ChangePasswordResult,
  type Device,
  type LogOutOthersResult,
} from "./devices";
import { keepCookies, withCookies, type RequestContext } from "./cookies";
import { ACCOUNT_LIMITS, slowedDown } from "./limits";
import { cancelInvite, inviteAdmin, joinAsAdmin, sendInviteAgain } from "./invites";
import { requestPasswordReset, resetPassword } from "./reset";
import {
  codeError,
  type AdminChangeResult,
  type CodeResult,
  type InviteChangeResult,
  type InviteResult,
  type JoinResult,
  type LogInResult,
  type ResetRequestResult,
  type ResetResult,
  type SendCodeResult,
  type SignUpResult,
} from "./results";
import { users } from "./tables";

/**
 * The Accounts module's interface (tickets 06 and 07): sign up, confirm the email with its code,
 * send the code again, log in, log out, who is this request, and reset a forgotten password.
 * Every input is checked again here with the forms' schemas; a refusal never says whether an
 * address has an account (story 8). Every try is counted by address and by account, and too
 * many are slowed down (story 14).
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

export type Accounts = {
  readonly signUp: (input: unknown, context: RequestContext) => Promise<SignUpResult>;
  readonly sendCodeAgain: (email: string, context: RequestContext) => Promise<SendCodeResult>;
  readonly confirmEmail: (input: unknown, context: RequestContext) => Promise<CodeResult>;
  readonly logIn: (input: unknown, context: RequestContext) => Promise<LogInResult>;
  readonly logOut: (context: RequestContext) => Promise<void>;
  readonly currentUser: (context: RequestContext) => Promise<AccountUser | null>;
  /** Email a reset code (story 12); the same answer whether or not the address has an account. */
  readonly requestPasswordReset: (
    input: unknown,
    context: RequestContext,
  ) => Promise<ResetRequestResult>;
  /** The code and a new password: ends every session, then logs this browser in (story 13). */
  readonly resetPassword: (input: unknown, context: RequestContext) => Promise<ResetResult>;
  /** Every Admin and invite, for the Admins page (ticket 08); "not found" for anyone else. */
  readonly listAdmins: (actor: AccountUser) => Promise<AdminList>;
  readonly inviteAdmin: AdminAction<InviteResult>;
  readonly sendInviteAgain: AdminAction<InviteChangeResult>;
  readonly cancelInvite: AdminAction<InviteChangeResult>;
  readonly deactivateAdmin: AdminAction<AdminChangeResult>;
  readonly reactivateAdmin: AdminAction<AdminChangeResult>;
  /** Join with an invite's code, choosing a name and password; logs this browser in. */
  readonly joinAsAdmin: (input: unknown, context: RequestContext) => Promise<JoinResult>;
  /** Change the password with the current one; other devices are logged out (ticket 12). */
  readonly changePassword: (
    input: unknown,
    context: RequestContext,
  ) => Promise<ChangePasswordResult>;
  /** The devices logged in to this browser's account, this one first (ticket 12). */
  readonly devices: (context: RequestContext) => Promise<readonly Device[]>;
  /** Log out of every other device; this one stays (ticket 12). */
  readonly logOutOtherDevices: (context: RequestContext) => Promise<LogOutOthersResult>;
};

/** An Admin's change: who is acting, what they sent, and their request. */
type AdminAction<R> = (actor: AccountUser, input: unknown, context: RequestContext) => Promise<R>;

const sessionUserSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["student", "admin"]),
  confirmed: z.boolean(),
  active: z.literal(true),
});

type Call<R> = (deps: AccountsDeps, auth: Auth, input: unknown, context: RequestContext) => R;

const signUp: Call<Promise<SignUpResult>> = async (deps, auth, input, context) => {
  const checked = signUpForm.check(input);
  if (!checked.ok) return { ok: false, reason: "invalid" };
  const email = checked.data.email;
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.signUp, context, email);
  if (slow !== null) return slow;
  await auth.api.signUpEmail({ body: checked.data, headers: context.headers });
  return { ok: true, email };
};

const confirmSchema = confirmForm.schema.extend({ email: emailField });

const confirmEmail: Call<Promise<CodeResult>> = async (deps, auth, input, context) => {
  const checked = confirmSchema.safeParse(input);
  if (!checked.success) return { ok: false, reason: "wrong" };
  const limit = ACCOUNT_LIMITS.codeEntry;
  const slow = await slowedDown(deps.limiter, limit, context, checked.data.email);
  if (slow !== null) return slow;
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
};

const logIn: Call<Promise<LogInResult>> = async (deps, auth, input, context) => {
  const checked = logInForm.check(input);
  if (!checked.ok) return { ok: false, reason: "no-match" };
  const { email, password } = checked.data;
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.logIn, context, email);
  if (slow !== null) return slow;
  try {
    const answer = await auth.api.signInEmail({
      body: { email, password, rememberMe: true },
      headers: context.headers,
      returnHeaders: true,
    });
    keepCookies(context.cookies, answer.headers);
    return { ok: true, role: answer.response.user.role === "admin" ? "admin" : "student" };
  } catch (error) {
    if (error instanceof APIError) return { ok: false, reason: "no-match" };
    throw error;
  }
};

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

/** A new confirmation code, only for an address waiting to be confirmed; counted either way. */
const sendCodeAgain: Call<Promise<SendCodeResult>> = async (deps, auth, input, context) => {
  const address = emailField.safeParse(input);
  if (!address.success) return { ok: true };
  const limit = ACCOUNT_LIMITS.codeSending;
  const slow = await slowedDown(deps.limiter, limit, context, address.data);
  if (slow !== null) return slow;
  const waiting = and(eq(users.email, address.data), eq(users.emailVerified, false));
  const [user] = await deps.db.select({ id: users.id }).from(users).where(waiting);
  if (user === undefined) return { ok: true };
  await auth.api.sendVerificationOTP({ body: { email: address.data, type: "email-verification" } });
  return { ok: true };
};

async function logOut(auth: Auth, context: RequestContext): Promise<void> {
  const answer = await auth.api.signOut({ headers: withCookies(context), returnHeaders: true });
  keepCookies(context.cookies, answer.headers);
}

export function createAccounts(deps: AccountsDeps): Accounts {
  const auth = createAuth(deps);
  /** Run a call with the request's correlation id, so its emails and log lines carry it. */
  const traced =
    <R>(call: Call<Promise<R>>) =>
    (input: unknown, context: RequestContext): Promise<R> =>
      withCorrelationId(context.correlationId, () => call(deps, auth, input, context));
  const asAdmin =
    <R>(call: AdminCall<R>): AdminAction<R> =>
    (actor, input, context) =>
      withCorrelationId(context.correlationId, () => call(deps, actor, input, context));
  return {
    signUp: traced(signUp),
    sendCodeAgain: traced(sendCodeAgain),
    confirmEmail: traced(confirmEmail),
    logIn: traced(logIn),
    logOut: (context) => withCorrelationId(context.correlationId, () => logOut(auth, context)),
    currentUser: (context) => currentUser(auth, context),
    requestPasswordReset: traced(requestPasswordReset),
    resetPassword: traced(resetPassword),
    listAdmins: (actor) => listAdmins(deps.db, actor),
    inviteAdmin: asAdmin(inviteAdmin),
    sendInviteAgain: asAdmin(sendInviteAgain),
    cancelInvite: asAdmin(cancelInvite),
    deactivateAdmin: asAdmin(deactivateAdmin),
    reactivateAdmin: asAdmin(reactivateAdmin),
    joinAsAdmin: traced(joinAsAdmin),
    changePassword: traced(changePassword),
    devices: (context) => devices(deps, auth, context),
    logOutOtherDevices: (context) =>
      withCorrelationId(context.correlationId, () => logOutOtherDevices(deps, auth, context)),
  };
}

/**
 * The check Attempts calls before a test starts: an Admin never takes tests (story 179), and a
 * Student confirms their email first (story 6).
 */
export function mayStartTests(
  user: Pick<AccountUser, "confirmed" | "role">,
): { readonly ok: true } | { readonly ok: false; readonly reason: "confirm-email" | "admin" } {
  if (user.role === "admin") return { ok: false, reason: "admin" };
  return user.confirmed ? { ok: true } : { ok: false, reason: "confirm-email" };
}
