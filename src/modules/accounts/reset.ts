import { and, eq } from "drizzle-orm";

import { emailField, forgotForm, resetForm } from "@/lib/forms/accounts";

import type { Auth, AccountsDeps } from "./auth";
import { keepCookies, type RequestContext } from "./cookies";
import { ACCOUNT_LIMITS, slowedDown } from "./limits";
import { codeError, type ResetRequestResult, type ResetResult } from "./results";
import { users } from "./tables";

/**
 * A forgotten password (stories 12 and 13): a 6-digit code emailed to the address, then the
 * code with a new password. The answer to asking is the same whether or not the address has an
 * account. A reset ends every session of the account, then logs this browser in.
 */

const resetSchema = resetForm.schema.extend({ email: emailField });

async function isActiveAccount(deps: AccountsDeps, email: string): Promise<boolean> {
  const active = and(eq(users.email, email), eq(users.active, true));
  const [user] = await deps.db.select({ id: users.id }).from(users).where(active);
  return user !== undefined;
}

export async function requestPasswordReset(
  deps: AccountsDeps,
  auth: Auth,
  input: unknown,
  context: RequestContext,
): Promise<ResetRequestResult> {
  const checked = forgotForm.check(input);
  if (!checked.ok) return { ok: false, reason: "invalid" };
  const { email } = checked.data;
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.codeSending, context, email);
  if (slow !== null) return slow;
  if (await isActiveAccount(deps, email))
    await auth.api.requestPasswordResetEmailOTP({ body: { email } });
  return { ok: true, email };
}

/** Log this browser in with the new password; the reset has already ended every session. */
export async function logInHere(
  auth: Auth,
  email: string,
  password: string,
  context: RequestContext,
): Promise<void> {
  const answer = await auth.api.signInEmail({
    body: { email, password, rememberMe: true },
    headers: context.headers,
    returnHeaders: true,
  });
  keepCookies(context.cookies, answer.headers);
}

export async function resetPassword(
  deps: AccountsDeps,
  auth: Auth,
  input: unknown,
  context: RequestContext,
): Promise<ResetResult> {
  const checked = resetSchema.safeParse(input);
  if (!checked.success) return { ok: false, reason: "invalid" };
  const { email, code, password } = checked.data;
  const slow = await slowedDown(deps.limiter, ACCOUNT_LIMITS.codeEntry, context, email);
  if (slow !== null) return slow;
  try {
    await auth.api.resetPasswordEmailOTP({ body: { email, otp: code, password } });
  } catch (error) {
    return codeError(error);
  }
  await logInHere(auth, email, password, context);
  return { ok: true };
}
