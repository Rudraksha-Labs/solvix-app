import { ArrowLeft, CircleCheck, CircleSlash } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { parseParams } from "@/lib/entry";
import { consultancyDetail, type ConsultancyDetail } from "@/modules/consultancies";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import styles from "../_parts/consultancies.module.css";
import { ConsultancyCards } from "../_parts/details-form";
import { StudentsCard } from "../_parts/students-card";
import { consultancyStudents } from "../_parts/students";
import { codeStateWords } from "../_parts/words";

export const metadata: Metadata = { title: "Consultancy" };

const consultancyParams = z.strictObject({ id: z.string().max(64) });

type Props = { readonly params: Promise<Record<string, string | string[] | undefined>> };

function joinedLine(detail: ConsultancyDetail): string {
  const n = detail.studentsJoined;
  return `${String(n)} Student${n === 1 ? "" : "s"} joined with its Partner Code.`;
}

function CodeState({ active }: Readonly<{ active: boolean }>): ReactNode {
  const { text, kind } = codeStateWords(active);
  const Icon = active ? CircleCheck : CircleSlash;
  return (
    <span className={styles["state"]} data-kind={kind}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {text}
    </span>
  );
}

/**
 * One Consultancy (stories 194 to 198; prototype: Consultancies, one Consultancy): its details
 * and Partner Code to edit (the code only while unused), the code's switch, and its Students,
 * downloadable as CSV. "Not found" for an id that is no Consultancy's.
 */
export default async function ConsultancyPage({ params }: Props): Promise<ReactNode> {
  await requireAdmin();
  const parsed = parseParams(consultancyParams, await params);
  const db = getDatabase();
  const detail = parsed.ok ? await consultancyDetail(db, parsed.data.id) : null;
  if (detail === null) notFound();
  const rows = await consultancyStudents(db, detail.id);
  return (
    <>
      <Link href="/admin/consultancies" className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
        All Consultancies
      </Link>
      <AdminPageHead
        title={detail.name}
        line={joinedLine(detail)}
        action={<CodeState active={detail.codeActive} />}
      />
      <div className={styles["page"]}>
        <ConsultancyCards key={detail.partnerCode} detail={detail} />
        <StudentsCard consultancyId={detail.id} rows={rows} />
      </div>
    </>
  );
}
