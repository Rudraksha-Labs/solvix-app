import { BookOpen, Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { bankCounts, bankFilterSchema, bankPage } from "@/modules/question-bank";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { PendingArea, PendingSection } from "@/components/brand/link-pending";

import { BankFilters } from "./_parts/bank-filters";
import { BankList } from "./_parts/bank-list";
import { BankPages } from "./_parts/bank-pages";
import styles from "./_parts/bank.module.css";
import { bankHead } from "./_parts/words";

export const metadata: Metadata = { title: "Question Bank" };

/** The tab shown first: there is no All (owner, 8 December 2026). */
const BANK_FIRST_MODULE = "reading";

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
 * first, one Module at a time by its tab (Reading first; no All), a page at a time with the page
 * buttons above the list (owner, 8 December 2026); the filters by Module, state and Test Kind held
 * in the address; "Import a Test" and the format's page at the top right.
 */
export default async function QuestionBankPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  await requireAdmin();
  const search = parseSearchParams(bankFilterSchema, await searchParams);
  if (!search.ok) notFound();
  const db = getDatabase();
  const filter = { ...search.data, module: search.data.module ?? BANK_FIRST_MODULE };
  const [list, counts] = await Promise.all([bankPage(db, filter), bankCounts(db)]);
  return (
    <div className={styles["page"]}>
      <AdminPageHead
        title="Question Bank"
        line={bankHead(counts.published)}
        action={<BankActions />}
      />
      <div className={styles["page"]}>
        <PendingArea>
          <BankFilters filter={filter} />
          <PendingSection>
            <BankList rows={list.rows} />
            <BankPages filter={filter} page={list.page} pages={list.pages} />
          </PendingSection>
        </PendingArea>
      </div>
    </div>
  );
}
