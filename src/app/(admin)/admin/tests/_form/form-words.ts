import type { FormModule, FormType, GroupRange, Work } from "@/lib/test-form";
import { QUESTION_TYPE_NAMES } from "@/lib/test-format";

/**
 * The entry form's words (ticket 29; prototype: Admin, Add a Test): the names of its parts and
 * the lines that say what a field is for. Shared by the form's components and their tests.
 */

export const TYPE_NAMES: Readonly<Record<FormType, string>> = {
  multiple_choice: QUESTION_TYPE_NAMES.multiple_choice,
  true_false_not_given: QUESTION_TYPE_NAMES.true_false_not_given,
  yes_no_not_given: QUESTION_TYPE_NAMES.yes_no_not_given,
  matching_headings: QUESTION_TYPE_NAMES.matching_headings,
  sentence_completion: QUESTION_TYPE_NAMES.sentence_completion,
  summary_completion: QUESTION_TYPE_NAMES.summary_completion,
  matching_information: QUESTION_TYPE_NAMES.matching_information,
  matching_features: QUESTION_TYPE_NAMES.matching_features,
  short_answer: QUESTION_TYPE_NAMES.short_answer,
  diagram_label_completion: QUESTION_TYPE_NAMES.diagram_label_completion,
  table_completion: QUESTION_TYPE_NAMES.table_completion,
  flow_chart_completion: QUESTION_TYPE_NAMES.flow_chart_completion,
  map_labelling: QUESTION_TYPE_NAMES.map_labelling,
};

/** The Question Types each Module may use (README section 7). */
export const TYPES_FOR: Readonly<Record<"reading" | "listening", readonly FormType[]>> = {
  reading: [
    "multiple_choice",
    "true_false_not_given",
    "yes_no_not_given",
    "matching_headings",
    "sentence_completion",
    "summary_completion",
    "matching_information",
    "matching_features",
    "diagram_label_completion",
    "short_answer",
    "table_completion",
    "flow_chart_completion",
  ],
  listening: [
    "multiple_choice",
    "true_false_not_given",
    "yes_no_not_given",
    "sentence_completion",
    "summary_completion",
    "table_completion",
    "flow_chart_completion",
    "matching_features",
    "map_labelling",
    "diagram_label_completion",
    "short_answer",
  ],
};

/** "Add a question", or what a question of this type is. */
export const ADD_QUESTION: Readonly<Record<FormType, string>> = {
  multiple_choice: "Add a question",
  true_false_not_given: "Add a statement",
  yes_no_not_given: "Add a statement",
  matching_headings: "Add a paragraph to match",
  sentence_completion: "Add a sentence",
  summary_completion: "Add a gap",
  matching_information: "Add a piece of information",
  matching_features: "Add a statement",
  short_answer: "Add a question",
  diagram_label_completion: "Add a label",
  table_completion: "Add a gap",
  flow_chart_completion: "Add a gap",
  map_labelling: "Add a place",
};

export const SECTION_WORD: Readonly<Record<FormModule, string>> = {
  reading: "Passage",
  listening: "Part",
  writing: "Task",
};

export const SECTIONS_WORD: Readonly<Record<FormModule, string>> = {
  reading: "Passages",
  listening: "Parts",
  writing: "Tasks",
};

export function plural(count: number, word: string): string {
  return `${String(count)} ${word}${count === 1 ? "" : "s"}`;
}

/** "Passage 2", "Part 1", "Task 1". */
export function sectionName(work: Work, index: number): string {
  if (work.module === "writing") return `Task ${String(work.tasks[index]?.task ?? index + 1)}`;
  return `${SECTION_WORD[work.module]} ${String(index + 1)}`;
}

/** "Questions 1 to 6", "Question 7", or "No questions yet". */
export function rangeWords(range: GroupRange | undefined): string {
  if (range === undefined || range.to < range.from) return "No questions yet";
  if (range.to === range.from) return `Question ${String(range.from)}`;
  return `Questions ${String(range.from)} to ${String(range.to)}`;
}

/** "1–6" for the outline and the tabs. */
export function shortRange(range: GroupRange | undefined): string {
  if (range === undefined || range.to < range.from) return "None yet";
  if (range.to === range.from) return String(range.from);
  return `${String(range.from)}–${String(range.to)}`;
}

/** The heading of the problems panel, by the Test's state. */
export function problemsTitle(published: boolean): string {
  return published
    ? "This published Test now has things missing"
    : "This Test cannot be published yet";
}

/** What happens to the Test while it has things to fix. */
export function problemsMeaning(state: "draft" | "published" | "hidden"): string {
  if (state === "published")
    return "Students keep the last complete version until these are fixed.";
  if (state === "hidden") return "It stays Hidden, and Students cannot see it.";
  return "It stays a Draft, and Students cannot see it.";
}

export const STATE_LINE: Readonly<Record<"draft" | "published" | "hidden", string>> = {
  draft: "Only Admins can see a Draft.",
  published: "Students can take this Test.",
  hidden: "Students cannot see this Test. Its Results are kept.",
};

export type SaveStatus = "saved" | "saving" | "unsaved" | "failed" | "refused";

/** The saved sign beside the title. */
export function savedWords(status: SaveStatus, state: "draft" | "published" | "hidden"): string {
  if (status === "saving") return "Saving…";
  if (status === "unsaved") return "Not saved yet";
  if (status === "failed") return "Not saved. Check the connection; it tries again as you type.";
  if (status === "refused")
    return "Not saved: the recording repeats another Test's. See what to fix.";
  return state === "draft" ? "Saved as a Draft" : "Saved";
}

/** The word count of a Model Answer against the minimum Students are asked for. */
export function modelAnswerWords(words: number, minimum: number | null): string {
  const counted = plural(words, "word");
  if (minimum === null || minimum <= 0) return `${counted}.`;
  if (words >= minimum) return `${counted}. Students are asked for at least ${String(minimum)}.`;
  return `${counted}. Shorter than the ${String(minimum)} words Students are asked for.`;
}

/** What the YouTube check found, in words. */
export type LinkState =
  | { readonly state: "unchecked" }
  | { readonly state: "checking" }
  | { readonly state: "plays"; readonly seconds: number | null; readonly listed: string | null }
  | { readonly state: "broken"; readonly problem: string }
  | { readonly state: "unknown" };

function minutesAndSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function linkWords(link: LinkState): string {
  if (link.state === "unchecked") return "The link has not been checked yet.";
  if (link.state === "checking") return "Checking the link…";
  if (link.state === "broken") return link.problem;
  if (link.state === "unknown")
    return "YouTube did not answer. Try again in a moment; the check runs again before publishing.";
  const length = link.seconds === null ? "" : `, ${minutesAndSeconds(link.seconds)} long`;
  const listed = link.listed === null ? "" : `, ${link.listed}`;
  return `The video plays${length}${listed}.`;
}

/** The Test Kind as the form names it; a Listening Test may still have it open (decision 204). */
export function kindWords(work: Work, named: Readonly<Record<Work["kind"], string>>): string {
  return work.module === "listening" && work.kindOpen === true
    ? "Test Kind chosen at the end"
    : named[work.kind];
}
