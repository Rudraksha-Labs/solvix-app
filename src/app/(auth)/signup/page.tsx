import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { currentUser } from "../../_server/accounts";
import { SignUpForm } from "../_components/sign-up-form";

export const metadata: Metadata = { title: "Create your account · Solvix" };

/** Sign up (prototype: Sign up; story 1). Someone already logged in goes Home. */
export default async function SignUpPage(): Promise<ReactNode> {
  if ((await currentUser()) !== null) redirect("/");
  return <SignUpForm />;
}
