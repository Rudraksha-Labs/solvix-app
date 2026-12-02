import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { currentUser } from "../../_server/accounts";
import { pendingEmail } from "../../_server/pending-email";
import { ConfirmForm } from "../_components/confirm-form";

export const metadata: Metadata = { title: "Confirm your email · Solvix" };

/**
 * Confirm the email with its code (story 5): for the address just signed up with, or for the
 * logged-in Student who has not confirmed yet. A confirmed Student goes Home.
 */
export default async function ConfirmEmailPage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user?.confirmed === true) redirect("/");
  const email = user?.email ?? (await pendingEmail());
  if (email === null) redirect("/signup");
  return <ConfirmForm email={email} loggedIn={user !== null} />;
}
