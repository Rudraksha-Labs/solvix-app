import "server-only";

import type { Executor } from "@/lib/db";
import { STUDENTS_PER_PAGE, type StudentsQuery } from "@/lib/forms/students";
import { findStudents, type StudentListRow } from "@/modules/accounts";
import { submittedCounts } from "@/modules/attempts";
import { listConsultancies, openLinksOf } from "@/modules/consultancies";
import { tierNames } from "@/modules/entitlements";
import { coversOf } from "@/modules/premium";

import { idFilters, type IdFilters, type StudentRowShown } from "./list-words";

/**
 * The Students list as an Admin sees it (ticket 40; stories 182, 183 and 192), put together from
 * the modules that own each part: names, emails, joined dates and accounts from Accounts, the
 * Tier from Premium with its names from Entitlements, the Consultancy Link from Consultancies and
 * the number of Attempts from Attempts. The filters become ids before Accounts finds the page, so
 * only the page shown is read in full.
 */

export type StudentsList = {
  /** Every Student, whatever the filters. */
  readonly everyone: number;
  /** The Students the search and filters keep. */
  readonly total: number;
  readonly page: number;
  readonly pages: number;
  readonly rows: readonly StudentRowShown[];
  readonly consultancies: readonly { readonly id: string; readonly name: string }[];
  readonly tierNames: readonly [string, string, string];
};

/** The largest CSV, far above Release 1's numbers; a list longer than this is cut. */
const CSV_MAX = 50_000;

type Filters = Pick<StudentsQuery, "q" | "tier" | "consultancy">;

async function filterIds(db: Executor, filters: Filters, at: Date): Promise<IdFilters> {
  const [covers, links] = await Promise.all([
    filters.tier === "all" ? new Map() : coversOf(db, null, at),
    filters.consultancy === "all" ? new Map() : openLinksOf(db, null),
  ]);
  return idFilters(filters, covers, links);
}

/** The modules' facts about these Students, joined into the list's rows. */
async function rowsOf(
  db: Executor,
  found: readonly StudentListRow[],
  at: Date,
): Promise<readonly StudentRowShown[]> {
  const ids = found.map((row) => row.id);
  const [covers, links, counts, names] = await Promise.all([
    coversOf(db, ids, at),
    openLinksOf(db, ids),
    submittedCounts(db, ids),
    tierNames(db),
  ]);
  return found.map((row) => {
    const cover = covers.get(row.id);
    const rank = cover?.rank ?? 0;
    return {
      ...row,
      tier: { name: names[rank], rank, trial: cover?.trial ?? false },
      endsAt: cover?.endsAt ?? null,
      link: links.get(row.id) ?? null,
      attempts: counts.get(row.id) ?? 0,
    };
  });
}

async function pageOf(db: Executor, query: StudentsQuery, ids: IdFilters) {
  const find = (page: number) =>
    findStudents(db, {
      ...{ query: query.q, include: ids.include, exclude: ids.exclude },
      ...{ offset: (page - 1) * STUDENTS_PER_PAGE, limit: STUDENTS_PER_PAGE },
    });
  const first = await find(query.page);
  const pages = Math.max(1, Math.ceil(first.total / STUDENTS_PER_PAGE));
  if (query.page <= pages) return { found: first, page: query.page, pages };
  return { found: await find(pages), page: pages, pages };
}

/** What the filter bar offers: every Consultancy, and the Tiers' names; and how many in all. */
async function around(db: Executor) {
  const all = { query: "", include: null, exclude: null, offset: 0, limit: 0 };
  const [everyone, consultancies, names] = await Promise.all([
    findStudents(db, all),
    listConsultancies(db),
    tierNames(db),
  ]);
  return {
    everyone: everyone.total,
    consultancies: consultancies.map((item) => ({ id: item.id, name: item.name })),
    tierNames: names,
  };
}

/** One page of the list; a page past the end shows the last. */
export async function studentsList(
  db: Executor,
  query: StudentsQuery,
  at: Date,
): Promise<StudentsList> {
  const ids = await filterIds(db, query, at);
  const [shown, rest] = await Promise.all([pageOf(db, query, ids), around(db)]);
  return {
    ...rest,
    ...{ total: shown.found.total, page: shown.page, pages: shown.pages },
    rows: await rowsOf(db, shown.found.rows, at),
  };
}

/** Every Student the search and filters keep, for the CSV (story 192). */
export async function studentsForCsv(
  db: Executor,
  filters: Filters,
  at: Date,
): Promise<readonly StudentRowShown[]> {
  const ids = await filterIds(db, filters, at);
  const found = await findStudents(db, {
    ...{ query: filters.q, include: ids.include, exclude: ids.exclude },
    ...{ offset: 0, limit: CSV_MAX },
  });
  return rowsOf(db, found.rows, at);
}
