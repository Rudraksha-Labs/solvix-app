import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { parseParams } from "@/lib/entry";
import { studentsByIds } from "@/modules/accounts";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import { studentPremium } from "../_parts/premium";
import { PeriodsCard } from "../_parts/periods-card";
import { PremiumCard } from "../_parts/premium-card";
import styles from "../_parts/student.module.css";

export const metadata: Metadata = { title: "Student" };

const studentParams = z.strictObject({ id: z.string().max(64) });

type Props = { readonly params: Promise<Record<string, string | string[] | undefined>> };

/**
 * One Student (prototype: Admin, One Student). Ticket 38 builds its Premium: the Tier and the
 * Premium Period now, turning Premium on directly, ending it early or moving its end, each with
 * a reason, and the Student's Premium Periods. Ticket 40 adds the rest of the page. "Not found"
 * for an id that is no Student's.
 */
export default async function StudentPage({ params }: Props): Promise<ReactNode> {
  await requireAdmin();
  const parsed = parseParams(studentParams, await params);
  if (!parsed.ok) notFound();
  const db = getDatabase();
  const [student] = await studentsByIds(db, [parsed.data.id]);
  if (student === undefined) notFound();
  const premium = await studentPremium(db, student, new Date());
  return (
    <div className={styles["page"]}>
      <div>
        <Link href="/admin/students" className={styles["back"]}>
          <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
          Students
        </Link>
        <AdminPageHead title={student.name} line={student.email} />
      </div>
      <PremiumCard premium={premium} />
      <PeriodsCard periods={premium.periods} />
    </div>
  );
}
