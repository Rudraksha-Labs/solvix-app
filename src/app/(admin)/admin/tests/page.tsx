import { BookOpen, Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { bankCounts, bankFilterSchema, listTests } from "@/modules/question-bank";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { BankFilters } from "./_parts/bank-filters";
import { BankList } from "./_parts/bank-list";
import styles from "./_parts/bank.module.css";
import { bankHead, countLine } from "./_parts/words";

export const metadata: Metadata = { title: "Question Bank" };

/** The page's main actions: the format, importing a Test, and adding one by hand. */
function BankActions(): ReactNode {
  return (
    <span className={styles["actions"]}>
      <ButtonLink href="/admin/tests/format" variant="ghost">
        <BookOpen aria-hidden="true" className={styles["icon"]} strokeWidth={2.2} />
        Read the format
      </ButtonLink>
      <ButtonLink href="/admin/tests/import" variant="ghost">
        <Upload aria-hidden="true" className={styles["icon"]} strokeWidth={2.2} />
        Import a Test
      </ButtonLink>
      <ButtonLink href="/admin/tests/new" variant="ink">
        <Plus aria-hidden="true" className={styles["icon"]} strokeWidth={2.2} />
        Add a Test
      </ButtonLink>
    </span>
  );
}

/**
 * The Question Bank (stories 209 and 210; prototype: Admin, Question Bank): every Test, newest
 * first, with filters by state, Module and Test Kind held in the address; "Import a Test" and the
 * format's page at the top right.
 */
export default async function QuestionBankPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  await requireAdmin();
  const search = parseSearchParams(bankFilterSchema, await searchParams);
  if (!search.ok) notFound();
  const db = getDatabase();
  const [rows, counts] = await Promise.all([listTests(db, search.data), bankCounts(db)]);
  const filtered = Object.keys(search.data).length > 0;
  return (
    <div className={styles["page"]}>
      <AdminPageHead
        title="Question Bank"
        line={bankHead(counts.published)}
        action={<BankActions />}
      />
      <div className={styles["page"]}>
        <BankFilters filter={search.data} />
        <p className={styles["count"]} role="status">
          {countLine(rows.length, counts.all)}
          {filtered ? <Link href="/admin/tests">Clear filters</Link> : null}
        </p>
        <BankList rows={rows} />
      </div>
    </div>
  );
}
