import { ArrowLeft, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { parseParams, parseSearchParams } from "@/lib/entry";
import { studentAccount, type StudentAccount } from "@/modules/accounts";

import { studentSupportRows } from "../../support/_parts/load";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import { DetailsCard, LinkCard } from "../_parts/link-card";
import { PeriodsCard } from "../_parts/periods-card";
import { studentPremium } from "../_parts/premium";
import { PremiumCard } from "../_parts/premium-card";
import { studentFacts } from "../_parts/student";
import {
  AllowanceCard,
  AttemptsCard,
  HistoryCard,
  RequestsCard,
  SupportCard,
} from "../_parts/student-cards";
import { AccountButton } from "../_parts/account-buttons";
import styles from "../_parts/student.module.css";
import { StatePill } from "../_parts/students-table";

export const metadata: Metadata = { title: "Student" };

const studentParams = z.strictObject({ id: z.string().max(64) });
const studentQuery = z.strictObject({
  attempts: z.coerce.number().int().min(1).max(100_000).optional(),
});

type Props = {
  readonly params: Promise<Record<string, string | string[] | undefined>>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function Head({ account, paying }: Readonly<{ account: StudentAccount; paying: boolean }>) {
  return (
    <div>
      <Link href="/admin/students" className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        All Students
      </Link>
      <AdminPageHead
        title={account.name}
        line={account.email}
        action={
          <span className={styles["head"]}>
            <StatePill kind={account.active ? "ok" : "off"}>
              {account.active ? "Active" : "Deactivated"}
            </StatePill>
            <AccountButton student={account} active={account.active} paying={paying} />
          </span>
        }
      />
    </div>
  );
}

function Deactivated(): ReactNode {
  return (
    <p className={styles["note"]} role="status">
      <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
      <span>
        This account is deactivated. The Student cannot log in. Their Attempts and Results are kept.
      </span>
    </p>
  );
}

/** The Student's support tickets (story 184), read on their own. */
async function StudentSupport({ account }: Readonly<{ account: StudentAccount }>) {
  const tickets = await studentSupportRows(getDatabase(), account, new Date());
  return <SupportCard tickets={tickets} />;
}

async function Cards({
  account,
  attemptsPage,
}: Readonly<{ account: StudentAccount; attemptsPage: number }>) {
  const db = getDatabase();
  const now = new Date();
  const premium = await studentPremium(db, account, now);
  const paying = premium.paying !== null;
  const facts = await studentFacts(db, account, { now, paying, attemptsPage });
  return (
    <div className={styles["page"]}>
      <Head account={account} paying={paying} />
      {account.active ? null : <Deactivated />}
      <div className={styles["grid"]}>
        <DetailsCard account={account} attempts={facts.attempts.total} />
        <LinkCard account={account} facts={facts} paying={paying} freeTier={premium.freeTier} />
        <PremiumCard premium={premium} />
        <AllowanceCard student={account} allowance={facts.allowance} />
      </div>
      <PeriodsCard periods={premium.periods} />
      <RequestsCard requests={facts.requests} />
      <AttemptsCard studentId={account.id} attempts={facts.attempts} />
      <StudentSupport account={account} />
      <HistoryCard history={facts.history} />
    </div>
  );
}

/**
 * One Student (tickets 38 and 40; stories 184 to 191; prototype: Admin, One Student): their
 * details, Consultancy Link and Trial, Tier and Premium Period, Monthly Allowance, Premium
 * Periods and Requests, Attempts (each Result opens as the Student sees it), support tickets and
 * the history of actions; with the changes an Admin may make, each with a reason. "Not found" for
 * an id that is no Student's, and for anyone who is not an Admin.
 */
export default async function StudentPage({ params, searchParams }: Props): Promise<ReactNode> {
  await requireAdmin();
  const parsed = parseParams(studentParams, await params);
  const query = parseSearchParams(studentQuery, await searchParams);
  if (!parsed.ok || !query.ok) notFound();
  const account = await studentAccount(getDatabase(), parsed.data.id);
  if (account === null) notFound();
  return <Cards account={account} attemptsPage={query.data.attempts ?? 1} />;
}
