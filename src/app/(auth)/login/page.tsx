import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { parseSearchParams, type RawParams } from "@/lib/entry";
import { safeNext } from "@/lib/forms/accounts";

import { currentUser } from "../../_server/accounts";
import { LogInForm } from "../_components/log-in-form";

export const metadata: Metadata = { title: "Log in · Solvix" };

const searchSchema = z.strictObject({ next: z.string().max(512).optional() });

/** Log in (story 9), then back to the page the visitor was going to. */
export default async function LogInPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(searchSchema, await searchParams);
  if (!search.ok) notFound();
  const next = safeNext(search.data.next);
  if ((await currentUser()) !== null) redirect(next);
  return <LogInForm next={next} />;
}
