import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { parseSearchParams, type RawParams } from "@/lib/entry";
import { safeNext } from "@/lib/forms/accounts";

import { currentUser } from "../../_server/accounts";
import { LogInForm } from "../_components/log-in-form";

export const metadata: Metadata = { title: "Log in | Solvix" };

const searchSchema = z.strictObject({ next: z.string().max(512).optional() });

/**
 * Log in (stories 9 and 174): one page for Students and Admins. A Student goes back to the page
 * they were going to; an Admin to the admin Overview.
 */
export default async function LogInPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(searchSchema, await searchParams);
  if (!search.ok) notFound();
  const next = safeNext(search.data.next);
  const user = await currentUser();
  if (user !== null) redirect(user.role === "admin" ? "/admin" : next);
  return <LogInForm next={next} />;
}
