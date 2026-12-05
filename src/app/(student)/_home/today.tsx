import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { staggerStyle } from "@/lib/motion";
import type { ListedTest } from "@/modules/question-bank";

import { KIND_NAMES, MODULE_NAMES } from "../tests/_words/test-words";
import styles from "./home.module.css";
import type { PickView } from "./view";
import { firstMockLine, firstMockTitle, HOME } from "./words";

/**
 * The pieces for today at the top of Home (stories 36 and 40; prototype: Home `.pick`, `.big`):
 * today's pick, a pressable piece that opens its start page, and for a Student with no Results
 * the invitation to a first Express Mock. Paired with the test left running or the Trial, the
 * pick shows its length and size as two small facts.
 */

const ARROW = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function Facts({ test }: Readonly<{ test: ListedTest }>): ReactNode {
  return (
    <span className={styles["facts"]} aria-hidden="true">
      <span>
        <b>{test.minutes} min</b>
        {HOME.onTheTimer}
      </span>
      <span>
        <b>{test.size}</b>
        {KIND_NAMES[test.kind]}
      </span>
    </span>
  );
}

export function PickCard({
  pick,
  paired,
  index,
}: Readonly<{ pick: PickView; paired: boolean; index: number }>): ReactNode {
  const { test } = pick;
  const meta = `${KIND_NAMES[test.kind]} · ${String(test.minutes)} min · ${test.size}.`;
  return (
    <Link
      href={`/tests/${test.id}`}
      className={`${styles["pick"] ?? ""} enter`}
      style={staggerStyle(index)}
      data-m={test.module}
      data-paired={paired ? "" : undefined}
      data-lit=""
    >
      <span className={styles["chip"]}>
        <ModuleGlyph module={test.module} />
      </span>
      <span className={styles["pickwords"]}>
        <span className={styles["eyebrow"]}>{HOME.pick}</span>
        <h3>{test.title}</h3>
        <span className={styles["meta"]}>
          {meta}
          {pick.why === null ? null : ` ${pick.why}`}
        </span>
      </span>
      {paired ? <Facts test={test} /> : null}
      <span className={styles["open"]} aria-hidden="true">
        {HOME.open}
        <ArrowRight {...ARROW} />
      </span>
    </Link>
  );
}

/** For a Student with no Results (story 40): the first Express Mock, as the big piece. */
export function FirstMock({ test }: Readonly<{ test: ListedTest | null }>): ReactNode {
  const shown = test?.module ?? "reading";
  return (
    <section className={`${styles["big"] ?? ""} enter`} data-m={shown} aria-labelledby="h-first">
      <span className={styles["shape"]} aria-hidden="true">
        <ModuleGlyph module={shown} />
      </span>
      <span className={styles["eyebrow"]}>{HOME.firstEyebrow}</span>
      <h2 id="h-first">
        {test === null ? HOME.startExpress : firstMockTitle(test.minutes, test.size)}
      </h2>
      <p>{firstMockLine(shown, MODULE_NAMES[shown])}</p>
      <Link className={styles["go"]} href={test === null ? "/tests" : `/tests/${test.id}`}>
        {test === null ? HOME.firstNone : HOME.firstGo}
        <ArrowRight {...ARROW} />
      </Link>
    </section>
  );
}
