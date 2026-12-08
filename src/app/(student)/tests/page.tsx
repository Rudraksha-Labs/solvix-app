import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { attemptInProgress, takeableModule } from "@/modules/attempts";
import { mockOffers } from "@/modules/entitlements";
import {
  openedTests,
  publishedIndex,
  publishedTests,
  readNewTestsNews,
} from "@/modules/question-bank";
import { takenTests } from "@/modules/results";

import { requireStudent } from "../../_server/student";
import { NewsRead } from "../_components/news-read";
import { RunningTest } from "../_components/running-test";
import { TestsView } from "./_parts/tests-view";
import { filterOf, showOf, testsPlan, testsView, type Filter } from "./_parts/view";
import type { ShowAll } from "@/components/show-all/address";
import type { PageModule } from "./_parts/view";

export const metadata: Metadata = { title: "Tests | Solvix" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The Tests page (ticket 24; stories 56, 60 to 69; prototype: Tests): the published Tests from
 * the Question Bank, "Taken" and the scores from this Student's own Results, and what each Test
 * Kind offers from Entitlements, all decided on the server. The Module filter is part of the
 * address (`?module=reading`); anything else shows "All". So is the "Show all" pop-up
 * (`show`, `q`, `page`; decision 186). Opening one Module's Tests reads the
 * news of its new Tests (owner, 6 December 2026).
 */
/** Opening one Module's Tests reads its new-Test news; answers how many were unread. */
function newsRead(studentId: string, filter: Filter, now: Date): Promise<number> {
  if (filter === "all") return Promise.resolve(0);
  return readNewTestsNews(getDatabase(), studentId, filter, now);
}

/** This Student's side of the page: Results, openings and what each Test Kind offers. */
async function studentSide(studentId: string, now: Date) {
  const db = getDatabase();
  const [taken, opened, offers] = await Promise.all([
    takenTests(db, studentId),
    openedTests(db, studentId),
    mockOffers(db, studentId, now),
  ]);
  return { taken, opened, offers: offers.kinds };
}

type Asked = { readonly filter: Filter; readonly show: ShowAll<PageModule> | null };

/**
 * The page's Tests: the light index planned into boxes and the "Show all" page (decision 186),
 * then the details of only those shown.
 */
async function viewOf(studentId: string, asked: Asked, now: Date) {
  const [index, side] = await Promise.all([
    publishedIndex(getDatabase()),
    studentSide(studentId, now),
  ]);
  const plan = testsPlan({ ...asked, index, taken: side.taken });
  const details = await publishedTests(getDatabase(), plan.ids);
  const byId = new Map(details.map((test) => [test.id, test]));
  return testsView(plan, { ...asked, ...side, details: byId, takeable: takeableModule });
}

async function pageOf(studentId: string, asked: Asked, now: Date): Promise<ReactNode> {
  const [view, running] = await Promise.all([
    viewOf(studentId, asked, now),
    attemptInProgress(getDatabase(), studentId, now),
  ]);
  return (
    <TestsView
      view={view}
      running={running === null ? null : <RunningTest running={running} now={now} />}
    />
  );
}

/** What the address asks for: the Module filter and the "Show all" pop-up. */
async function askedOf(searchParams: SearchParams): Promise<Asked> {
  const params = await searchParams;
  return { filter: filterOf(params["module"]), show: showOf(params) };
}

export default async function TestsPage({
  searchParams,
}: Readonly<{ searchParams: SearchParams }>): Promise<ReactNode> {
  const user = await requireStudent();
  const asked = await askedOf(searchParams);
  const now = new Date();
  const [read, page] = await Promise.all([
    newsRead(user.id, asked.filter, now),
    pageOf(user.id, asked, now),
  ]);
  return (
    <>
      {read > 0 ? <NewsRead /> : null}
      {page}
    </>
  );
}
