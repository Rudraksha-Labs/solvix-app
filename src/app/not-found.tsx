import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { PATH_HEADER } from "@/lib/security/login";

import { currentUser } from "./_server/accounts";
import { apiAddress, homeFor } from "./_server/home";

/**
 * An address with nothing at it (owner, 6 December 2026, decision 150): a logged-in Student goes
 * home, an Admin to the admin area, anyone else to log in. The same for an unknown address, a
 * record that is not yours and an admin address asked by a non-Admin (story 178). An /api
 * address is a program's, so it keeps its plain 404.
 */
export default async function NotFound(): Promise<ReactNode> {
  if (apiAddress((await headers()).get(PATH_HEADER))) return <p>Not found.</p>;
  redirect(homeFor(await currentUser()));
}
