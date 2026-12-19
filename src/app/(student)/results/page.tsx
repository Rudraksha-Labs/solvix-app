import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { resultsSearch } from "@/lib/forms/results";
import type { TestKind } from "@/lib/test-format";
import { resultsPage, type ResultsPage } from "@/modules/results";

import { requireStudent } from "../../_server/student";
import type { PageModule } from "../tests/_parts/view";
import { ResultsView } from "./_parts/results-view";
import {
  askedOf,
  BOX_RESULTS,
  modulesOf,
  resultsView,
  SHOW_ALL_RESULTS,
  type Asked,
  type ResultsView as View,
} from "./_parts/view";

export const metadata: Metadata = { title: "Results | Solvix" };

type Read = { readonly studentId: string; readonly now: Date };

/** One Module's two boxes: the newest five of each Test Kind (decision 186). */
async function boxesOf(read: Read, module: PageModule) {
  const box = (kind: TestKind): Promise<ResultsPage> =>
    resultsPage(
      getDatabase(),
      { studentId: read.studentId, kind, module, page: 1, size: BOX_RESULTS },
      read.now,
    );
  const [express, moduleMocks] = await Promise.all([box("express"), box("module")]);
  return [module, { express, module: moduleMocks }] as const;
}

/** The "Show all" pop-up's page, searched by title (decision 186); null when it is closed. */
async function showAllOf(read: Read, asked: Asked): Promise<ResultsPage | null> {
  const { show } = asked;
  if (show === null) return null;
  const input = { studentId: read.studentId, kind: show.kind, module: show.module };
  const paging = { page: show.page, size: SHOW_ALL_RESULTS, query: show.query };
  return resultsPage(getDatabase(), { ...input, ...paging }, read.now);
}

/** Every Module's boxes and the pop-up's page, read on the server from this Student's Results. */
async function viewOf(read: Read, asked: Asked): Promise<View> {
  const [boxes, showAll] = await Promise.all([
    Promise.all(modulesOf(asked.filter).map((module) => boxesOf(read, module))),
    showAllOf(read, asked),
  ]);
  return resultsView(asked, { boxes: new Map(boxes), showAll, now: read.now });
}

/**
 * Results (ticket 34; stories 137, 139 and 270; decisions 131 and 186; prototype: Results): every
 * Attempt the Student has submitted, each Module with two boxes, Express Mocks and Module Mocks,
 * newest first, and "Show all" opening the pop-up of every Result of one kind, a page at a time,
 * searched by title. The filter and the pop-up are the page's address, checked on the server;
 * anything else in it is "not found". Only the Student's own Results are read.
 */
export default async function ResultsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const search = parseSearchParams(resultsSearch, await searchParams);
  if (!search.ok) notFound();
  const user = await requireStudent();
  const read = { studentId: user.id, now: new Date() };
  return <ResultsView view={await viewOf(read, askedOf(search.data))} />;
}
