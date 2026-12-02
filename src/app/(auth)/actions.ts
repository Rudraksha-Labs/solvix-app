"use server";

import { redirect } from "next/navigation";

import { defineFormAction } from "@/lib/entry/server";
import { confirmForm, emptyForm, logInForm, safeNext, signUpForm } from "@/lib/forms/accounts";

import { accounts, browserContext, currentUser } from "../_server/accounts";
import { forgetPendingEmail, pendingEmail, rememberPendingEmail } from "../_server/pending-email";

/**
 * The server actions of signing up, confirming and logging in (ticket 06). Each is checked by
 * defineFormAction (same origin, strict schema, safe errors) and asks the Accounts module; none
 * logs an email, a name, a password or a code.
 */

export type AuthProblem = {
  readonly problem: "invalid" | "no-match" | "no-email" | "wrong" | "expired" | "too-many";
};

export const signUp = defineFormAction(signUpForm, async (input, { correlationId, logger }) => {
  const result = await accounts().signUp(input, await browserContext(correlationId));
  if (!result.ok) {
    logger.warn("sign-up refused", { reason: "invalid_input" });
    return { problem: "invalid" } satisfies AuthProblem;
  }
  await rememberPendingEmail(result.email);
  logger.info("sign-up handled");
  redirect("/confirm-email");
});

export const logIn = defineFormAction(logInForm, async (input, { correlationId, logger }) => {
  const result = await accounts().logIn(input, await browserContext(correlationId));
  if (!result.ok) {
    logger.info("log-in refused", { reason: result.reason });
    return { problem: "no-match" } satisfies AuthProblem;
  }
  logger.info("logged in");
  redirect(safeNext(input.next));
});

/** The address to confirm: the logged-in Student's, or the one just signed up with. */
async function emailToConfirm(): Promise<string | null> {
  const user = await currentUser();
  return user === null ? pendingEmail() : user.email;
}

export const confirmEmail = defineFormAction(
  confirmForm,
  async (input, { correlationId, logger }) => {
    const email = await emailToConfirm();
    if (email === null) return { problem: "no-email" } satisfies AuthProblem;
    const context = await browserContext(correlationId);
    const result = await accounts().confirmEmail({ email, code: input.code }, context);
    if (!result.ok) {
      logger.info("code refused", { reason: result.reason });
      return { problem: result.reason } satisfies AuthProblem;
    }
    await forgetPendingEmail();
    logger.info("email confirmed");
    redirect("/");
  },
);

export const sendCodeAgain = defineFormAction(
  emptyForm,
  async (_input, { correlationId, logger }) => {
    const email = await emailToConfirm();
    if (email !== null) await accounts().sendCodeAgain(email, await browserContext(correlationId));
    logger.info("code asked for again");
    return { sent: true } as const;
  },
);

export const logOut = defineFormAction(emptyForm, async (_input, { correlationId, logger }) => {
  await accounts().logOut(await browserContext(correlationId));
  logger.info("logged out");
  redirect("/login");
});
