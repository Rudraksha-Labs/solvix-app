import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { parseSearchParams } from "@/lib/entry";
import {
  queryOf,
  STUDENTS_PATH,
  STUDENTS_PER_PAGE,
  studentsQuery,
  type StudentsQuery,
} from "@/lib/forms/students";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { DownloadStudentsCsv } from "./_parts/download-csv";
import { studentsList } from "./_parts/list";
import { countWords } from "./_parts/list-words";
import styles from "./_parts/list.module.css";
import { StudentsFilters } from "./_parts/students-filters";
import { Pager, StudentsTable } from "./_parts/students-table";

export const metadata: Metadata = { title: "Students" };

type Props = { readonly searchParams: Promise<Record<string, string | string[] | undefined>> };

function filtered(query: StudentsQuery): boolean {
  return query.q !== "" || query.tier !== "all" || query.consultancy !== "all";
}

/** "Showing 1–25 of 340 Students", with "Clear filters" while any is set. */
function CountLine({
  query,
  total,
  page,
}: Readonly<{ query: StudentsQuery; total: number; page: number }>): ReactNode {
  return (
    <p className={styles["count"]} aria-live="polite">
      {countWords({ total, page, perPage: STUDENTS_PER_PAGE })}
      {filtered(query) ? (
        <Link className={styles["link"]} href={STUDENTS_PATH}>
          Clear filters
        </Link>
      ) : null}
    </p>
  );
}

/**
 * Students (ticket 40; stories 182, 183 and 192; prototype: Admin, Students): every Student,
 * newest first, 25 to a page, found by name or email and filtered by Tier and Consultancy, all
 * read on the server from the address; "Download CSV" at the top right takes the same filters.
 * "Not found" for anyone who is not an Admin, and for an address the schema refuses.
 */
export default async function StudentsPage({ searchParams }: Props): Promise<ReactNode> {
  await requireAdmin();
  const parsed = parseSearchParams(studentsQuery, await searchParams);
  if (!parsed.ok) notFound();
  const query = queryOf(parsed.data);
  const now = new Date();
  const list = await studentsList(getDatabase(), query, now);
  const shown = { ...query, page: list.page };
  return (
    <div className={styles["page"]}>
      <AdminPageHead
        title="Students"
        line={`${String(list.everyone)} Student${list.everyone === 1 ? "" : "s"}.`}
        action={<DownloadStudentsCsv query={query} />}
      />
      <StudentsFilters
        query={query}
        tierNames={list.tierNames}
        consultancies={list.consultancies}
      />
      <CountLine query={query} total={list.total} page={list.page} />
      <StudentsTable
        rows={list.rows}
        now={now}
        empty={
          list.everyone === 0
            ? "No Students yet. They appear here once they create an account."
            : "No Students match. Clear the search or the filters."
        }
      />
      <Pager query={shown} page={list.page} pages={list.pages} />
    </div>
  );
}
