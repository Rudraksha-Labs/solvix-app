import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";

import { requireAdmin } from "../../../_server/admin";
import { AdminPageHead } from "../_components/admin-page";
import { FailedList } from "./_parts/failed-list";
import { FlaggedList } from "./_parts/flagged-list";
import { aiMarkingShown } from "./_parts/load";
import styles from "./_parts/marking.module.css";
import { SampleList } from "./_parts/sample-list";
import { Card, MonthFigures, ProviderFacts, SettingsLink } from "./_parts/sections";
import { AI_MARKING } from "./_parts/words";

export const metadata: Metadata = { title: "AI Marking" };

/**
 * AI Marking (ticket 32; stories 247 to 252; ADR 0006; prototype: Admin, AI Marking): this
 * month's figures; the failed Markings with "Run again"; the flagged Markings to read, each
 * kept or changed with a reason the Student reads; a random sample of recent Markings drawn each
 * morning; and the AI Provider with "Test the connection". No teacher marks anything, there is
 * no pass rule, and no warning about an unchecked provider (decision 97).
 */
export default async function AiMarkingPage(): Promise<ReactNode> {
  await requireAdmin();
  const shown = await aiMarkingShown(getDatabase(), new Date());
  return (
    <div className={styles["page"]}>
      <AdminPageHead title={AI_MARKING.title} line={AI_MARKING.line} action={<SettingsLink />} />
      <Card id="mk-month" title={AI_MARKING.month}>
        <MonthFigures month={shown.month} />
      </Card>
      <Card id="mk-failed" title={AI_MARKING.failed}>
        <FailedList failed={shown.failed} now={shown.now} />
      </Card>
      <Card id="mk-flagged" title={AI_MARKING.flagged} line={AI_MARKING.flaggedLine}>
        <FlaggedList toRead={shown.toRead} read={shown.read} now={shown.now} />
      </Card>
      <Card id="mk-sample" title={AI_MARKING.sample} line={AI_MARKING.sampleLine}>
        <SampleList sample={shown.sample} now={shown.now} />
      </Card>
      <Card id="mk-provider" title={AI_MARKING.provider}>
        <ProviderFacts provider={shown.provider} />
      </Card>
    </div>
  );
}
