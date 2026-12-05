import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { parseSearchParams, type RawParams } from "@/lib/entry";
import { supportQuery } from "@/lib/forms/support";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { supportPage } from "./_parts/load";
import { SupportFilters } from "./_parts/support-filters";
import styles from "./_parts/support.module.css";
import { TicketDetail } from "./_parts/ticket-detail";
import { TicketList } from "./_parts/ticket-list";
import { headLine, SUPPORT_WORDS } from "./_parts/words";

export const metadata: Metadata = { title: "Support" };

/**
 * Support (ticket 42; stories 253 to 256; prototype: Admin, Support): every ticket, Open and In
 * progress oldest first, then resolved ones newest first, filtered by status and by what it is
 * about; beside it from 1100 px the open ticket (the one asked for, else the first), one at a time
 * on a phone. "Not found" for anyone who is not an Admin, for an address the schema refuses, and
 * for a ticket number that is no ticket's.
 */
export default async function SupportPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  await requireAdmin();
  const query = parseSearchParams(supportQuery, await searchParams);
  if (!query.ok) notFound();
  const data = await supportPage(getDatabase(), query.data, new Date());
  if (data === null) notFound();
  const filtered = query.data.status !== undefined || query.data.subject !== undefined;
  return (
    <div className={styles["page"]}>
      <AdminPageHead title={SUPPORT_WORDS.title} line={headLine(data.open)} />
      <SupportFilters query={query.data} />
      <div
        className={styles["split"]}
        data-step={query.data.open === undefined ? "list" : "detail"}
      >
        <TicketList rows={data.rows} openId={data.detail?.id ?? null} filtered={filtered} />
        {data.detail === null ? null : <TicketDetail ticket={data.detail} />}
      </div>
    </div>
  );
}
