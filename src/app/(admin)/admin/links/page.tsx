import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { tierNames } from "@/modules/entitlements";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { DecidedList } from "./_parts/decided-list";
import styles from "./_parts/links.module.css";
import { decidedRows, waitingRows } from "./_parts/rows";
import { WaitingList } from "./_parts/waiting-list";
import { headLine } from "./_parts/words";

export const metadata: Metadata = { title: "Consultancy links" };

/**
 * Consultancy links (ticket 15; stories 199 to 202; prototype: Admin, Consultancy links): the
 * links waiting for approval, oldest first, each with "Approve" (which says it links the Student
 * and starts the Trial, with its end) and "Reject" (with a reason the Student reads); then the
 * decided links with who decided and when.
 */
export default async function LinksPage(): Promise<ReactNode> {
  await requireAdmin();
  const db = getDatabase();
  const [waiting, decided, names] = await Promise.all([
    waitingRows(db, new Date()),
    decidedRows(db),
    tierNames(db),
  ]);
  return (
    <div className={styles["page"]}>
      <AdminPageHead
        title="Consultancy links"
        line={headLine(waiting.rows.length, waiting.terms)}
      />
      <section className={styles["section"]} aria-labelledby="lk-wait">
        <h2 id="lk-wait" className={styles["hidden"]}>
          Waiting for approval
        </h2>
        <WaitingList rows={waiting.rows} freeTier={names[0]} />
      </section>
      <section className={styles["section"]} aria-labelledby="lk-done">
        <h2 id="lk-done">Decided</h2>
        <DecidedList rows={decided} />
      </section>
    </div>
  );
}
