import {
  ArrowLeft,
  FileText,
  Headphones,
  Keyboard,
  ListChecks,
  Pause,
  PenLine,
  Ticket,
  Volume2,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { getDatabase } from "@/lib/db";
import { dayMonthWords } from "@/lib/time";
import { mayStartTests } from "@/modules/accounts";
import { startFacts, type StartFacts } from "@/modules/attempts";
import { monthlyAllowance } from "@/modules/entitlements";
import { noteTestOpened } from "@/modules/question-bank";
import { testHistory } from "@/modules/results";

import { requireStudent } from "../../../_server/student";
import { KIND_NAMES, MODULE_NAMES, plural } from "../_words/test-words";
import { filterHref } from "../_parts/filters";
import { filterOf } from "../_parts/view";
import { startTest } from "./actions";
import { StartAction as Action } from "./_parts/start-action";
import styles from "./_parts/start.module.css";
import {
  allowanceWords,
  questionsWords,
  passageWords,
  recordingWords,
  START,
  taskWords,
} from "./_parts/words";
import { HelpSpot } from "../../_help/help-context";
import { NewsRead } from "../../_components/news-read";

export const metadata: Metadata = { title: "Start a test | Solvix" };

type Line = readonly [icon: ReactNode, text: ReactNode];

function Lines({ lines }: Readonly<{ lines: readonly Line[] }>): ReactNode {
  return (
    <ul className={styles["inside"]}>
      {lines.map(([icon, text], index) => (
        <li key={index}>
          {icon}
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

function Hero({ facts }: Readonly<{ facts: StartFacts }>): ReactNode {
  return (
    <section className={styles["hero"]} aria-labelledby="page-title">
      <div className={styles["kind"]}>
        <ModuleChip module={facts.module} />
        <span>
          {MODULE_NAMES[facts.module]} · {KIND_NAMES[facts.kind]}
        </span>
      </div>
      <h1 id="page-title">{facts.title}</h1>
      <div className={styles["facts"]}>
        <p className={styles["fact"]}>
          <b>{facts.minutes} min</b>
          <span>on the timer</span>
        </p>
        <p className={styles["fact"]}>
          <b>
            {facts.module === "writing"
              ? plural(facts.passages, "task", "tasks")
              : plural(facts.questions, "question", "questions")}
          </b>
          <span>in this test</span>
        </p>
      </div>
    </section>
  );
}

/** What a Writing Test holds (ticket 27): each task and its minimum. */
function taskLines(facts: StartFacts): readonly Line[] {
  return facts.tasks.map((task): Line => [
    <PenLine key="t" aria-hidden="true" strokeWidth={2.4} />,
    taskWords(task),
  ]);
}

function Inside({ facts }: Readonly<{ facts: StartFacts }>): ReactNode {
  const icon = <ListChecks aria-hidden="true" strokeWidth={2.4} />;
  const lines: readonly Line[] =
    facts.module === "writing"
      ? taskLines(facts)
      : [
          facts.module === "listening"
            ? [
                <Headphones key="r" aria-hidden="true" strokeWidth={2.4} />,
                recordingWords(facts.passages),
              ]
            : [
                <FileText key="p" aria-hidden="true" strokeWidth={2.4} />,
                passageWords(facts.passages, facts.passageTitle),
              ],
          [icon, questionsWords(facts.parts.reduce((total, part) => total + part.questions, 0))],
        ];
  return (
    <section className={styles["card"]} aria-labelledby="inside-title">
      <h2 id="inside-title">{START.inside}</h2>
      <Lines lines={lines} />
    </section>
  );
}

function Before({ facts, restartsOn }: Readonly<{ facts: StartFacts; restartsOn: string }>) {
  const lines: Line[] = [
    [
      <Pause key="p" aria-hidden="true" strokeWidth={2.4} />,
      <>
        <b>{START.paused}</b> {START.pausedMore}
      </>,
    ],
  ];
  if (facts.module === "listening")
    lines.push([<Volume2 key="v" aria-hidden="true" strokeWidth={2.4} />, START.noPausing]);
  if (facts.module === "writing")
    lines.push([<Keyboard key="k" aria-hidden="true" strokeWidth={2.4} />, START.noPasting]);
  if (facts.decision.ok)
    lines.push([
      <Ticket key="t" aria-hidden="true" strokeWidth={2.4} />,
      allowanceWords(facts.kind, facts.decision.left, restartsOn),
    ]);
  return (
    <section className={styles["card"]} aria-labelledby="before-title">
      <h2 id="before-title">{START.before}</h2>
      <Lines lines={lines} />
    </section>
  );
}

/**
 * A Test's start page (ticket 19; story 70; prototype: Start page): what the Test holds, its
 * length, that the timer cannot be paused, and the allowance it uses with how many are left; for
 * a Test taken before, how often and the last score, with "Take it again" (ticket 35).
 * Everything is decided on the server; the start itself waits for the confirmation. A Test that
 * cannot be opened (a Draft, Hidden, unknown, or a Module whose screen comes later) is "not
 * found".
 */
/**
 * The start page's facts, the day the allowance starts again, and how often the Student took the
 * Test with the last score (ticket 35); null when it cannot open. Opening it is noted, so the Test
 * is no longer "New" (decision 184).
 */
async function pageFacts(studentId: string, testId: string) {
  const at = new Date();
  const db = getDatabase();
  const [facts, allowance, taken] = await Promise.all([
    startFacts(db, { studentId, testId, at }),
    monthlyAllowance(db, studentId, at),
    testHistory(db, { studentId, testId }, at),
  ]);
  if (facts === null) return null;
  return {
    facts,
    restartsOn: dayMonthWords(allowance.restartsAt),
    taken,
    // Opening the start page ends the Test's "New" for this Student (decision 184).
    first: await noteTestOpened(db, { studentId, testId: facts.testId, at }),
  };
}

type StartProps = {
  readonly params: Promise<{ testId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function StartPage({ params, searchParams }: StartProps): Promise<ReactNode> {
  const user = await requireStudent();
  const back = filterHref(filterOf((await searchParams)["from"]));
  const shown = await pageFacts(user.id, (await params).testId);
  if (shown === null) notFound();
  const { facts, restartsOn } = shown;
  return (
    <div className={styles["page"]} data-m={facts.module}>
      <HelpSpot testId={facts.testId} />
      {shown.first ? <NewsRead /> : null}
      <Link className={styles["back"]} href={back}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.4} />
        {START.back}
      </Link>
      <div className={styles["start"]}>
        <Hero facts={facts} />
        <div className={styles["stack"]}>
          <Inside facts={facts} />
          <Before facts={facts} restartsOn={restartsOn} />
          <Action
            facts={facts}
            confirmed={mayStartTests(user).ok}
            restartsOn={restartsOn}
            back={back}
            start={startTest}
            taken={shown.taken}
          />
        </div>
      </div>
    </div>
  );
}
