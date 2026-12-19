import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { DecidedList } from "./_parts/decided-list";
import { DetailPopup } from "./_parts/detail-popup";
import { RequestDetail } from "./_parts/request-detail";
import styles from "./_parts/requests.module.css";
import { requestsPage } from "./_parts/rows";
import { MoreWaiting, WaitingList } from "./_parts/waiting-list";
import { headLine } from "./_parts/words";

export const metadata: Metadata = { title: "Premium Requests" };

/** The page's address: the request opened (`?open=`), or nothing; anything else is "not found". */
const pageQuery = z.strictObject({ open: z.uuid().optional() });

/**
 * Premium Requests (ticket 38; stories 203 to 207; prototype: Admin, Premium Requests): the
 * waiting requests oldest first, one opened in a pop-up with the Student's details, their earlier requests and
 * the proof full size, approved with the Tier and length filled in (for an upgrade, fixed) or
 * rejected with a reason; then the decided requests with who decided them and when.
 */
export default async function RequestsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  await requireAdmin();
  const query = parseSearchParams(pageQuery, await searchParams);
  if (!query.ok) notFound();
  const now = new Date();
  const data = await requestsPage(getDatabase(), query.data.open, now);
  return (
    <div className={styles["page"]}>
      <AdminPageHead
        title="Premium Requests"
        line={headLine(data.waiting.length)}
        action={<MoreWaiting rows={data.waiting} openId={data.detail?.id ?? null} />}
      />
      <WaitingList rows={data.waiting} openId={data.detail?.id ?? null} />
      {data.detail === null ? null : (
        <DetailPopup key={data.detail.id} title="Premium Request">
          <RequestDetail request={data.detail} now={now} />
        </DetailPopup>
      )}
      <section className={styles["section"]} aria-labelledby="rq-done">
        <h2 id="rq-done">Decided</h2>
        <DecidedList rows={data.decided} />
      </section>
    </div>
  );
}
