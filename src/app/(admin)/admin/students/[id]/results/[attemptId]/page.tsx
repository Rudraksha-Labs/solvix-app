import { ArrowLeft, Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { RetakeComparison } from "@/app/(student)/results/[attemptId]/_parts/retake";
import { ResultView } from "@/app/(student)/results/[attemptId]/_parts/result-view";
import { readingShown, writingShown } from "@/app/(student)/results/[attemptId]/_parts/shown-load";
import { WritingResultView } from "@/app/(student)/results/[attemptId]/_parts/writing-result";
import { getDatabase } from "@/lib/db";
import { parseParams } from "@/lib/entry";
import { studentAccount, type StudentAccount } from "@/modules/accounts";
import { attemptResult, resultHistory, type AttemptResult } from "@/modules/results";

import { requireAdmin } from "../../../../../../_server/admin";
import styles from "../../../_parts/student.module.css";

export const metadata: Metadata = { title: "A Student's Result" };

const resultParams = z.strictObject({ id: z.string().max(64), attemptId: z.string().max(64) });

type Props = { readonly params: Promise<Record<string, string | string[] | undefined>> };

function Top({ account }: Readonly<{ account: StudentAccount }>): ReactNode {
  return (
    <div className={styles["viewTop"]}>
      <Link href={`/admin/students/${account.id}`} className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        {account.name}
      </Link>
      <p className={styles["viewNote"]} role="status">
        <Eye aria-hidden="true" strokeWidth={2.2} />
        <span>
          {account.name}&apos;s Result, as they see it. Read only: nothing here can be changed.
        </span>
      </p>
    </div>
  );
}

type Finished = Exclude<AttemptResult, { readonly state: "running" }>;

async function View({ account, result }: Readonly<{ account: StudentAccount; result: Finished }>) {
  const now = new Date();
  const history = await resultHistory(
    getDatabase(),
    { studentId: account.id, attemptId: result.attemptId },
    now,
  );
  const retake = {
    lead: history === null ? null : <RetakeComparison history={history} now={now} />,
    end: null,
  };
  const top = <Top account={account} />;
  if (result.module === "writing")
    return (
      <WritingResultView
        result={result}
        shown={await writingShown(result, account.id)}
        top={top}
        retake={retake}
      />
    );
  return <ResultView shown={await readingShown(result, account.id)} top={top} retake={retake} />;
}

/**
 * A Student's Result as the Student sees it (ticket 40; story 190), read only: built from the
 * Attempt and the entitlement copied when it started, exactly as on the Student's own page, with
 * the comparison with the time before; no way to take the Test again or to the Tiers. "Not found"
 * for an Attempt that is not this Student's, one still running, and anyone who is not an Admin.
 */
export default async function StudentResultPage({ params }: Props): Promise<ReactNode> {
  await requireAdmin();
  const parsed = parseParams(resultParams, await params);
  if (!parsed.ok) notFound();
  const db = getDatabase();
  const account = await studentAccount(db, parsed.data.id);
  if (account === null) notFound();
  const result = await attemptResult(db, {
    studentId: account.id,
    attemptId: parsed.data.attemptId,
  });
  if (result === null || result.state === "running") notFound();
  return <View account={account} result={result} />;
}
