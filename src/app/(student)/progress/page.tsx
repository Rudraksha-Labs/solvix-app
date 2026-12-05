import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { filterOf, progressSearch } from "@/lib/forms/progress";
import { progressReport } from "@/modules/progress";

import { currentUser } from "../../_server/accounts";
import { ProgressView } from "./_parts/progress-view";

export const metadata: Metadata = { title: "Progress · Solvix" };

/**
 * Progress (ticket 36; stories 141 to 149; prototype: Progress): the Student's overall report,
 * read on the server from their own Results only. The filters are the page's address, checked
 * here; anything else in it is "not found".
 */
export default async function ProgressPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(progressSearch, await searchParams);
  if (!search.ok) notFound();
  const user = await currentUser();
  if (user === null) notFound();
  const report = await progressReport(getDatabase(), {
    studentId: user.id,
    filter: filterOf(search.data),
    at: new Date(),
  });
  return <ProgressView report={report} />;
}
