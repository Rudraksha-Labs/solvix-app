import { bandText } from "@/lib/forms/band-tables";
import {
  filtered,
  type ProgressFilter,
  type ProgressKind,
  type ProgressPeriod,
} from "@/lib/forms/progress";
import { QUESTION_TYPE_NAMES, type QuestionType } from "@/lib/test-format";
import { dateWords, shortDayWords } from "@/lib/time";
import type { GoalShown, NextStep, Overall, StandingModule } from "@/modules/progress";

import { KIND_PLURALS, MODULE_NAMES, plural } from "../../tests/_words/test-words";

/**
 * The words of the Progress page (ticket 36; prototype: Progress). Pure, safe in the browser.
 * Sentence case; glossary words keep their capitals (DS-5). Every band is called an estimate.
 */

export const PROGRESS = {
  title: "Progress",
  intro: "Your goal, where you stand in each Module, and how you got here.",
  introEmpty: "Your goal, where you stand and how you got there. It fills in as you take tests.",
  estimate: "Every Band Score on this page is an estimate, not an official IELTS score.",
  filters: "Filters",
  kindLabel: "Kind of mock",
  periodLabel: "Period",
  everything: "Showing everything.",
  showing: "Showing:",
  clear: "Clear filters",
  asTable: "Show as a table",
  asChart: "Show as a chart",
  goalEyebrow: "Your goal",
  changeGoal: "Change my goal",
  overallNow: "overall now, estimate",
  overallLocked: "overall now",
  firstEyebrow: "Nothing to chart yet",
  firstTitle: "One short test starts the line",
  firstText:
    "Take a five-minute Express Mock. Your score lands here, and every test after it adds to the picture.",
  firstLink: "Take my first Express Mock",
  noFirst: "No Express Mock is ready yet. New Tests are added often.",
  speakingSoon: "Coming soon",
} as const;

export const KIND_CHOICES: readonly {
  readonly value: ProgressKind | "";
  readonly label: string;
}[] = [
  { value: "", label: "Every kind" },
  { value: "express", label: "Express Mock" },
  { value: "module", label: "Module Mock" },
];

export const PERIOD_CHOICES: readonly {
  readonly value: ProgressPeriod | "";
  readonly label: string;
}[] = [
  { value: "", label: "All time" },
  { value: "30", label: "Last 30 days" },
  { value: "7", label: "Last 7 days" },
];

/** The four Writing Criteria as one list (the first is Task 1's or Task 2's). */
export const CRITERIA_NAMES = [
  "Task Achievement / Response",
  "Coherence and Cohesion",
  "Lexical Resource",
  "Grammatical Range and Accuracy",
] as const;

export function moduleName(module: StandingModule): string {
  return MODULE_NAMES[module];
}

/** What the filters are set to, in words: "Reading, Module Mocks, last 7 days". */
export function filterWords(filter: ProgressFilter): string {
  if (!filtered(filter)) return PROGRESS.everything;
  const period = PERIOD_CHOICES.find((choice) => choice.value === filter.period);
  const parts = [
    filter.module === null ? "" : MODULE_NAMES[filter.module],
    filter.kind === null ? "" : KIND_PLURALS[filter.kind],
    filter.period === null ? "" : (period?.label.toLowerCase() ?? ""),
  ];
  return `${PROGRESS.showing} ${parts.filter((part) => part !== "").join(", ")}.`;
}

/** The days to the exam: "53 days to your exam". */
export function daysWords(daysLeft: number): string {
  if (daysLeft < 0) return "Your exam date has passed";
  if (daysLeft === 0) return "Your exam is today";
  return `${plural(daysLeft, "day", "days")} to your exam`;
}

function examDay(examDate: string): string {
  return dateWords(new Date(`${examDate}T06:00:00Z`));
}

/** The Goal's heading: "Band 7.0 by 24 Jan 2027". */
export function goalHeading(goal: GoalShown): string {
  const { targetBand, examDate } = goal;
  if (targetBand === null && examDate === null) return "Set your goal";
  if (targetBand === null) return `Your exam on ${examDay(examDate ?? "")}`;
  if (examDate === null) return `Band ${bandText(targetBand)}`;
  return `Band ${bandText(targetBand)} by ${examDay(examDate)}`;
}

function gapWords(gap: number): string {
  if (gap === 0.5) return "Half a band";
  if (gap === 1) return "One band";
  return `${bandText(gap)} bands`;
}

/** The line under the stones, "here to there". */
export function goalLine(input: {
  readonly goal: GoalShown;
  readonly overall: Overall | null;
  readonly bands: boolean;
  readonly bandComesWith: string | null;
}): string {
  const { goal, overall } = input;
  if (!input.bands)
    return input.bandComesWith === null
      ? "Your Express Mock scores below show how you are doing."
      : `Your overall estimate comes with ${input.bandComesWith}. Until then, your Express Mock scores below show how you are doing.`;
  if (goal.targetBand === null) return "Choose the band you need to see how far there is to go.";
  if (overall === null) return "Your first Module Mock shows where you stand.";
  const gap = goal.targetBand - overall.band;
  if (gap <= 0)
    return `You are at your target of ${bandText(goal.targetBand)}. Hold it until the exam.`;
  const days =
    goal.daysLeft !== null && goal.daysLeft > 0
      ? `, and ${plural(goal.daysLeft, "day", "days")} to do it`
      : "";
  return `${gapWords(gap)} from here to there${days}.`;
}

/** Which Modules the overall estimate is from. */
export function overallNote(overall: Overall): string {
  const names = overall.modules.map((module) => MODULE_NAMES[module]);
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`
      : (names[0] ?? "");
  return `Estimated from your latest ${list} Module ${overall.modules.length === 1 ? "Mock" : "Mocks"}. Speaking is not counted yet.`;
}

/** A date on a chart: "29 Nov". */
export function chartDay(at: Date): string {
  return shortDayWords(at);
}

/** A week on a chart, from its Monday "2026-11-30": "30 Nov". */
export function weekDay(start: string): string {
  return shortDayWords(new Date(`${start}T06:00:00Z`));
}

/** One next step in words. */
export function nextWords(step: NextStep, bands: boolean): string {
  const name = MODULE_NAMES[step.module];
  if (!bands) return `Practise ${name}`;
  if (step.now === null) return `Take a ${name} Module Mock to see where you stand.`;
  const reason =
    step.lowestCriterion !== null
      ? ` ${CRITERIA_NAMES[step.lowestCriterion] ?? ""} is your lowest Criterion.`
      : step.weakest === null
        ? ""
        : ` ${typeName(step.weakest.type)} costs you the most marks.`;
  if (step.gap === null) return `${name} is at ${bandText(step.now)}.${reason}`;
  if (step.gap <= 0) return `You have reached ${bandText(step.now)} in ${name}.${reason}`;
  return `${gapWords(step.gap)} to go in ${name}.${reason}`;
}

/** A Question Type's name on screen (glossary: Question Type). */
export function typeName(type: QuestionType): string {
  return QUESTION_TYPE_NAMES[type];
}

const MINUTES_IN_HOUR = 60;

/** Time spent in tests for Totals: minutes under an hour, so time spent never reads "0 hours". */
export function timeInTests(minutes: number): { readonly value: string; readonly label: string } {
  if (minutes < MINUTES_IN_HOUR)
    return {
      value: String(minutes),
      label: minutes === 1 ? "minute in tests" : "minutes in tests",
    };
  const hours = Math.round(minutes / MINUTES_IN_HOUR);
  return { value: String(hours), label: hours === 1 ? "hour in tests" : "hours in tests" };
}
