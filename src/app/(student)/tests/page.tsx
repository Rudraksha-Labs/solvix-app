import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { attemptInProgress } from "@/modules/attempts";

import { currentUser } from "../../_server/accounts";
import { LaterPage } from "../_components/later-page";
import { RunningTest } from "../_components/running-test";
import styles from "./tests.module.css";

export const metadata: Metadata = { title: "Tests · Solvix" };

/**
 * Tests (ticket 09 holds its place; ticket 24 builds it). Ticket 19: a test left running, with
 * the way back to it.
 */
export default async function TestsPage(): Promise<ReactNode> {
  const user = await currentUser();
  const now = new Date();
  const running = user === null ? null : await attemptInProgress(getDatabase(), user.id, now);
  return (
    <div className={styles["tests"]}>
      <LaterPage
        title="Tests"
        line="Every Express Mock and Module Mock you can take will be here."
      />
      {running === null ? null : <RunningTest running={running} now={now} />}
    </div>
  );
}
