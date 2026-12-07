import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { currentUser } from "../../_server/accounts";
import { JoinAdminForm } from "../_components/join-admin-form";

export const metadata: Metadata = { title: "Join as an Admin | Solvix" };

/**
 * Join Solvix as an Admin (story 176): the page the invite email links to, always light like
 * the log-in page. Someone already logged in goes to their own side.
 */
export default async function JoinAdminPage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user !== null) redirect(user.role === "admin" ? "/admin" : "/");
  return <JoinAdminForm />;
}
