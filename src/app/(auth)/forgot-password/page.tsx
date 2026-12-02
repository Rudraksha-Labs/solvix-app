import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { currentUser } from "../../_server/accounts";
import { resetEmail } from "../../_server/pending-email";
import { ForgotForm } from "../_components/forgot-form";
import { ResetForm } from "../_components/reset-form";

export const metadata: Metadata = { title: "Forgot your password · Solvix" };

/**
 * Forgot password (stories 12 to 14): first the email, then the emailed code and a new password.
 * A logged-in Student changes their password in Settings instead (ticket 12), so goes Home.
 */
export default async function ForgotPasswordPage(): Promise<ReactNode> {
  if ((await currentUser()) !== null) redirect("/");
  const email = await resetEmail();
  return email === null ? <ForgotForm /> : <ResetForm email={email} />;
}
