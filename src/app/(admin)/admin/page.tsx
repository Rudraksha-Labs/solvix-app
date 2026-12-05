import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";

import { requireAdmin } from "../../_server/admin";
import { overviewFacts } from "./_overview/load";
import { NeedsToday, OverviewFigures } from "./_overview/overview";
import styles from "./_overview/overview.module.css";
import { overviewFigures, todayItems } from "./_overview/words";
import { AdminPageHead } from "./_components/admin-page";

export const metadata: Metadata = { title: "Overview" };

/**
 * The admin Overview (ticket 43; stories 174, 180 and 181; decision 128; prototype: Admin,
 * Overview): where an Admin lands. One row of plain figures, each opening its list, then one short
 * "Needs you today" list, most urgent first, and nothing else. Read on the server at each visit;
 * "not found" for anyone who is not an Admin.
 */
export default async function AdminOverviewPage(): Promise<ReactNode> {
  await requireAdmin();
  const facts = await overviewFacts(getDatabase(), new Date());
  return (
    <div className={styles["page"]}>
      <AdminPageHead title="Overview" />
      <OverviewFigures figures={overviewFigures(facts)} />
      <NeedsToday items={todayItems(facts)} />
    </div>
  );
}
