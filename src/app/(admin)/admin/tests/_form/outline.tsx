"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import { groupRanges, problemSection, sectionCount, type Work } from "@/lib/test-form";
import type { TestState } from "@/modules/question-bank";

import { IconButton } from "./bits";
import { useForm } from "./form-context";
import {
  plural,
  problemsMeaning,
  problemsTitle,
  sectionName,
  shortRange,
  TYPE_NAMES,
} from "./form-words";
import styles from "./form.module.css";

/**
 * Finding one's way in the form (story 216): the outline of the Test, at the side on a wide
 * screen and in a sheet on a phone, with a mark where something is missing; and the problems
 * panel, which lists what still stops publishing, each line taking the Admin to its place.
 */

export type GoTo = (section: number | null, anchor: string) => void;

function Flag(): ReactNode {
  return (
    <span className={styles["flag"]} title="Something is missing here">
      <CircleAlert aria-hidden="true" />
      <span className="sr-only">Something is missing here</span>
    </span>
  );
}

function groupsOf(work: Work, section: number): readonly { type: keyof typeof TYPE_NAMES }[] {
  if (work.module === "reading") return work.passages[section]?.groups ?? [];
  if (work.module === "listening") return work.parts[section]?.groups ?? [];
  return [];
}

function GroupLines({ section, goTo }: Readonly<{ section: number; goTo: GoTo }>): ReactNode {
  const { work } = useForm();
  const groups = groupsOf(work, section);
  const ranges = groupRanges(work)[section] ?? [];
  if (groups.length === 0) return null;
  return (
    <ol>
      {groups.map((group, index) => (
        <li key={index}>
          <button
            type="button"
            onClick={() => {
              goTo(section, `group-${String(section)}-${String(index)}`);
            }}
          >
            <span>{TYPE_NAMES[group.type]}</span>
            <span>{shortRange(ranges[index])}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

type LineProps = {
  readonly section: number;
  readonly tab: number;
  readonly flagged: boolean;
  readonly goTo: GoTo;
};

function SectionLine({ section, tab, flagged, goTo }: Readonly<LineProps>): ReactNode {
  const { work } = useForm();
  return (
    <li>
      <button
        type="button"
        aria-current={section === tab ? "true" : undefined}
        onClick={() => {
          goTo(section, `section-${String(section)}`);
        }}
      >
        <b>
          {sectionName(work, section)}
          {flagged ? <Flag /> : null}
        </b>
      </button>
      <GroupLines section={section} goTo={goTo} />
    </li>
  );
}

function EndLine({ count, onClick }: Readonly<{ count: number; onClick: () => void }>): ReactNode {
  return (
    <li>
      <button type="button" onClick={onClick}>
        <b>
          {count > 0 ? <CircleAlert aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          {count > 0 ? `${plural(count, "thing")} to fix` : "Ready to publish"}
        </b>
      </button>
    </li>
  );
}

type OutlineProps = {
  readonly tab: number;
  readonly problems: readonly string[];
  readonly goTo: GoTo;
  readonly showProblems: () => void;
};

export function Outline({ tab, problems, goTo, showProblems }: Readonly<OutlineProps>): ReactNode {
  const { work } = useForm();
  const flagged = new Set(problems.map((problem) => problemSection(work, problem)));
  return (
    <nav className={styles["outline"]} aria-label="Outline of the Test">
      <span className={styles["eyebrow"]}>Outline</span>
      <ol className={styles["ol"]}>
        <li>
          <button
            type="button"
            onClick={() => {
              goTo(null, "details");
            }}
          >
            <b>Details{flagged.has(null) ? <Flag /> : null}</b>
            <span>Title, length, state</span>
          </button>
        </li>
        {Array.from({ length: sectionCount(work) }, (_, section) => (
          <SectionLine
            key={section}
            section={section}
            tab={tab}
            flagged={flagged.has(section)}
            goTo={goTo}
          />
        ))}
        <EndLine count={problems.length} onClick={showProblems} />
      </ol>
    </nav>
  );
}

function panelLine(state: TestState, problems: number): string {
  if (problems > 0) return `${plural(problems, "thing")} to fix. ${problemsMeaning(state)}`;
  return state === "published" ? "This Test is published." : "This Test can be published.";
}

function ProblemList({
  problems,
  goTo,
}: Readonly<{ problems: readonly string[]; goTo: GoTo }>): ReactNode {
  const { work } = useForm();
  if (problems.length === 0) return null;
  return (
    <ul>
      {problems.map((problem) => (
        <li key={problem}>
          <button
            type="button"
            className={styles["linkish"]}
            onClick={() => {
              goTo(problemSection(work, problem), anchorOf(work, problem));
            }}
          >
            {problem}
          </button>
        </li>
      ))}
    </ul>
  );
}

type PanelProps = {
  readonly state: TestState;
  readonly problems: readonly string[];
  readonly goTo: GoTo;
  readonly onClose: () => void;
};

export function ProblemsPanel({ state, problems, goTo, onClose }: Readonly<PanelProps>): ReactNode {
  const ok = problems.length === 0;
  return (
    <section
      className={styles["problems"]}
      id="problems"
      tabIndex={-1}
      data-ok={ok ? "true" : undefined}
      role={ok ? undefined : "alert"}
      aria-labelledby="problems-head"
    >
      <div className={styles["problemsHead"]}>
        {ok ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
        <h2 id="problems-head">
          {ok ? "Nothing is missing" : problemsTitle(state === "published")}
        </h2>
        <IconButton icon="cross" label="Close this list" onClick={onClose} />
      </div>
      <p>{panelLine(state, problems.length)}</p>
      <ProblemList problems={problems} goTo={goTo} />
    </section>
  );
}

/** Where on the page a problem is: its question, its passage, part or task, or the details. */
function anchorOf(work: Work, problem: string): string {
  const question = /^Question (\d+)/.exec(problem)?.[1];
  if (question !== undefined) return `question-${question}`;
  const section = problemSection(work, problem);
  return section === null ? "details" : `section-${String(section)}`;
}
