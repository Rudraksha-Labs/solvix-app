import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { clockWords } from "@/components/test/clock";
import type { InProgress } from "@/modules/attempts";

import styles from "./running-test.module.css";

/**
 * A test left running (ticket 19; story 76; prototype: Home, "a test left running"), on Home
 * and the Tests page: its title, the time left as the server sees it, and the way back to it.
 */
export function RunningTest({
  running,
  now,
}: Readonly<{ running: InProgress; now: Date }>): ReactNode {
  return (
    <section className={styles["run"]} data-m={running.module} aria-labelledby="running-title">
      <span className={styles["eyebrow"]}>
        <ModuleGlyph module={running.module} />
        Left running
      </span>
      <h2 id="running-title">{running.title}</h2>
      <p className={styles["left"]}>
        <b>{clockWords(running.deadline.getTime() - now.getTime())}</b>
        <span>left on the timer. It is still running.</span>
      </p>
      <Link className={styles["go"]} href={`/attempts/${running.attemptId}`}>
        Continue the test
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Link>
    </section>
  );
}
