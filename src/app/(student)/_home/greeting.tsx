import { CalendarDays } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";
import { dateWords } from "@/lib/time";

import styles from "./home.module.css";
import { greetingWords, HOME } from "./words";

/**
 * The greeting (stories 32, 33 and 279; decision 141; design system 10.11 `.target-chip`):
 * "Hello" and the first name ("Welcome" before any Result), then the Goal as small violet pills:
 * the exam date, then the target band, each when set, opening Progress where it is changed;
 * "Set your goal" when neither is. The Tier is not repeated here: the top bar shows it (owner,
 * 7 December 2026). The banners and the waiting link's line follow as children.
 */
export type GreetingShown = {
  readonly name: string;
  readonly hasResults: boolean;
  readonly goal: { readonly targetBand: number | null; readonly examDate: string | null };
};

function examDay(examDate: string): string {
  return dateWords(new Date(`${examDate}T06:00:00Z`));
}

function GoalMark(): ReactNode {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.6" className={styles["dot"]} />
    </svg>
  );
}

/** One pill: its mark, a small name and the value, opening Progress where the Goal is changed. */
function Pill({
  kind,
  label,
  name,
  value,
  icon,
}: Readonly<{
  kind: "exam" | "goal";
  label: string;
  name: string;
  value: string;
  icon: ReactNode;
}>): ReactNode {
  return (
    <Link href="/progress" className={styles["target"]} data-kind={kind} aria-label={label}>
      {icon}
      <span>
        <small>{name}</small>
        <b>{value}</b>
      </span>
    </Link>
  );
}

/**
 * The Goal beside the greeting: the exam date in a pill of its own, then the target band, each
 * when set (owner, 7 December 2026); "Set your goal" when neither is.
 */
function GoalPills({ goal }: Readonly<{ goal: GreetingShown["goal"] }>): ReactNode {
  const { targetBand, examDate } = goal;
  if (targetBand === null && examDate === null) {
    return (
      <Link href="/progress" className={styles["target"]}>
        <GoalMark />
        <span className={styles["setGoal"]}>{HOME.setGoal}</span>
      </Link>
    );
  }
  return (
    <>
      {examDate === null ? null : (
        <Pill
          kind="exam"
          label={`${HOME.yourExam}: ${examDay(examDate)}`}
          name={HOME.yourExam}
          value={examDay(examDate)}
          icon={<CalendarDays aria-hidden="true" strokeWidth={2.2} />}
        />
      )}
      {targetBand === null ? null : (
        <Pill
          kind="goal"
          label={`${HOME.yourGoal}: band ${bandText(targetBand)}`}
          name={HOME.yourGoal}
          value={`Band ${bandText(targetBand)}`}
          icon={<GoalMark />}
        />
      )}
    </>
  );
}

export function Greeting({
  shown,
  children,
}: Readonly<{ shown: GreetingShown; children?: ReactNode }>): ReactNode {
  return (
    <div className={styles["hello"]}>
      <h1>{greetingWords(shown.name, shown.hasResults)}</h1>
      <div className={styles["chips"]}>
        <GoalPills goal={shown.goal} />
      </div>
      {children}
      {shown.hasResults ? null : <p className={styles["empty"]}>{HOME.empty}</p>}
    </div>
  );
}
