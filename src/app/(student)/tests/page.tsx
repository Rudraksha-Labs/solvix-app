import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { attemptInProgress, takeableModule } from "@/modules/attempts";
import { mockOffers } from "@/modules/entitlements";
import { publishedTests, readNewTestsNews } from "@/modules/question-bank";
import { takenTests } from "@/modules/results";

import { requireStudent } from "../../_server/student";
import { NewsRead } from "../_components/news-read";
import { RunningTest } from "../_components/running-test";
import { TestsView } from "./_parts/tests-view";
import { filterOf, testsView, type Filter } from "./_parts/view";

export const metadata: Metadata = { title: "Tests | Solvix" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The Tests page (ticket 24; stories 56, 60 to 69; prototype: Tests): the published Tests from
 * the Question Bank, "Taken" and the scores from this Student's own Results, and what each Test
 * Kind offers from Entitlements, all decided on the server. The Module filter is part of the
 * address (`?module=reading`); anything else shows "All". Opening one Module's Tests reads the
 * news of its new Tests (owner, 6 December 2026).
 */
/** Opening one Module's Tests reads its new-Test news; answers how many were unread. */
function newsRead(studentId: string, filter: Filter, now: Date): Promise<number> {
  if (filter === "all") return Promise.resolve(0);
  return readNewTestsNews(getDatabase(), studentId, filter, now);
}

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
  const user = await requireStudent();
  const filter = filterOf((await searchParams)["module"]);
  const now = new Date();
  const [read, page] = await Promise.all([
    newsRead(user.id, filter, now),
    pageOf(user.id, filter, now),
  ]);
  return (
    <>
      {read > 0 ? <NewsRead /> : null}
      {page}
    </>
  );
}
