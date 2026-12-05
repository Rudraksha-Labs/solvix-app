import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { resultsSearch, type ResultsSearch } from "@/lib/forms/results";
import { resultsPage } from "@/modules/results";

import { currentUser } from "../../_server/accounts";
import { ResultsView } from "./_parts/results-view";
import type { ResultsView as View } from "./_parts/view";

export const metadata: Metadata = { title: "Results · Solvix" };

/** Both boxes, each a page of this Student's own Results, read on the server. */
async function viewOf(studentId: string, search: ResultsSearch, now: Date): Promise<View> {
  const db = getDatabase();
  const only = search.module ?? null;
  const [express, moduleMocks] = await Promise.all([
    resultsPage(
      db,
      { studentId, kind: "express", module: only, page: search["express-page"] ?? 1 },
      now,
    ),
    resultsPage(
      db,
      { studentId, kind: "module", module: only, page: search["module-page"] ?? 1 },
      now,
    ),
  ]);
  return { filter: search.module ?? "all", boxes: { express, module: moduleMocks }, now };
}

/**
 * Results (ticket 34; stories 137, 139 and 270; decision 131; prototype: Results): every Attempt
 * the Student has submitted, as two boxes, Express Mocks and Module Mocks, newest first, a page at
 * a time, filtered by Module. The filter and each box's page are the page's address, checked on
 * the server; anything else in it is "not found". Only the Student's own Results are read.
 */
export default async function ResultsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(resultsSearch, await searchParams);
  if (!search.ok) notFound();
  const user = await currentUser();
  if (user === null) notFound();
  return <ResultsView view={await viewOf(user.id, search.data, new Date())} />;
}
