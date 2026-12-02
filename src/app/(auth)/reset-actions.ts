"use server";

import { redirect } from "next/navigation";

import { defineFormAction } from "@/lib/entry/server";
import { emptyForm, forgotForm, resetForm } from "@/lib/forms/accounts";

import { accounts, browserContext } from "../_server/accounts";
import { forgetResetEmail, rememberResetEmail, resetEmail } from "../_server/pending-email";
import { asProblem } from "./problem";

/**
 * The server actions of Forgot password (ticket 07; stories 12 to 14): ask for a code, send it
 * again, use another email, and choose a new password with the code. The answer to asking is the
 * same whether or not the address has an account. None logs an email, a password or a code.
 */

export const askForResetCode = defineFormAction(
  forgotForm,
  async (input, { correlationId, logger }) => {
    const result = await accounts().requestPasswordReset(
      input,
      await browserContext(correlationId),
    );
    if (!result.ok) {
      logger.info("reset code refused", { reason: result.reason });
      return asProblem(result);
    }
    await rememberResetEmail(result.email);
    logger.info("reset code asked for");
    redirect("/forgot-password");
  },
);

export const sendResetCodeAgain = defineFormAction(
  emptyForm,
  async (_input, { correlationId, logger }) => {
    const email = await resetEmail();
    if (email === null) return asProblem({ ok: false, reason: "no-email" });
    const context = await browserContext(correlationId);
    const result = await accounts().requestPasswordReset({ email }, context);
    logger.info("reset code asked for again", { reason: result.ok ? "ok" : result.reason });
    return result.ok ? ({ sent: true } as const) : asProblem(result);
  },
);

export const clearResetEmail = defineFormAction(emptyForm, async (_input, { logger }) => {
  await forgetResetEmail();
  logger.info("reset email cleared");
  redirect("/forgot-password");
});

export const chooseNewPassword = defineFormAction(
  resetForm,
  async (input, { correlationId, logger }) => {
    const email = await resetEmail();
    if (email === null) return asProblem({ ok: false, reason: "no-email" });
    const context = await browserContext(correlationId);
    const result = await accounts().resetPassword({ email, ...input }, context);
    if (!result.ok) {
      logger.info("password reset refused", { reason: result.reason });
      return asProblem(result);
    }
    await forgetResetEmail();
    logger.info("password reset; other sessions ended");
    redirect("/");
  },
);
