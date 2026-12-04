import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { attemptInProgress, takeableModule } from "@/modules/attempts";
import { mockOffers } from "@/modules/entitlements";
import { publishedTests } from "@/modules/question-bank";
import { takenTests } from "@/modules/results";

import { currentUser } from "../../_server/accounts";
import { RunningTest } from "../_components/running-test";
import { TestsView } from "./_parts/tests-view";
import { filterOf, testsView, type Filter } from "./_parts/view";

export const metadata: Metadata = { title: "Tests · Solvix" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The Tests page (ticket 24; stories 56, 60 to 69; prototype: Tests): the published Tests from
 * the Question Bank, "Taken" and the scores from this Student's own Results, and what each Test
 * Kind offers from Entitlements, all decided on the server. The Module filter is part of the
 * address (`?module=reading`); anything else shows "All".
 */
async function pageOf(studentId: string, filter: Filter, now: Date): Promise<ReactNode> {
  const db = getDatabase();
  const [tests, taken, offers, running] = await Promise.all([
    publishedTests(db),
    takenTests(db, studentId),
    mockOffers(db, studentId, now),
    attemptInProgress(db, studentId, now),
  ]);
  return (
    <TestsView
      view={testsView({ filter, tests, taken, offers: offers.kinds, takeable: takeableModule })}
      running={running === null ? null : <RunningTest running={running} now={now} />}
    />
  );
}

export default async function TestsPage({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) notFound();
  return pageOf(user.id, filterOf((await searchParams)["module"]), new Date());
}
