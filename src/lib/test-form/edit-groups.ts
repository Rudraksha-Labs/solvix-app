import { changeGroups, type SectionMove } from "./edit-sections";
import { changeAt, copyAt, moveAt, removeAt } from "./list";
import { ownGap, romanAt, romanIndex } from "./numbers";
import { newGroup, newQuestion } from "./shapes";
import type { FormType, Work, WorkGroup } from "./work";

/**
 * Changing question groups (stories 217, 218 and 224): add one of a Question Type, copy, move or
 * remove it, change its instruction, word limit or summary text, change its Question Type, and
 * add, change or remove its headings. Questions renumber themselves, as numbers follow the order.
 */

/** Where a group is: its passage or part, then its place there. */
export type GroupAt = { readonly section: number; readonly group: number };

export function addGroup(work: Work, section: number, type: FormType): Work {
  return changeGroups(work, section, (groups) => [...groups, newGroup(type)]);
}

export function copyGroup(work: Work, at: GroupAt): Work {
  return changeGroups(work, at.section, (groups) => copyAt(groups, at.group));
}

export function moveGroup(work: Work, at: GroupAt, by: SectionMove): Work {
  return changeGroups(work, at.section, (groups) => moveAt(groups, at.group, by));
}

export function removeGroup(work: Work, at: GroupAt): Work {
  return changeGroups(work, at.section, (groups) => removeAt(groups, at.group));
}

/** Changes the group itself. */
export function changeGroup(
  work: Work,
  at: GroupAt,
  change: (group: WorkGroup) => WorkGroup,
): Work {
  return changeGroups(work, at.section, (groups) => changeAt(groups, at.group, change));
}

export type GroupFields = Partial<Pick<WorkGroup, "instruction" | "wordLimit" | "text">>;

export function changeGroupFields(work: Work, at: GroupAt, fields: GroupFields): Work {
  return changeGroup(work, at, (group) => ({ ...group, ...fields }));
}

/**
 * The group as another Question Type: the fields now fit the new type; each question keeps its
 * words where the new type has them, its explanation and where it is found; answers are set again.
 */
export function changeGroupType(work: Work, at: GroupAt, type: FormType): Work {
  return changeGroup(work, at, (group) => {
    const fresh = newGroup(type);
    const keepsPrompt = type !== "summary_completion" && type !== "matching_headings";
    const questions = group.questions.map((question) => ({
      ...newQuestion(type),
      prompt: keepsPrompt ? question.prompt : "",
      explanation: question.explanation,
      source: type === "matching_headings" ? "" : question.source,
    }));
    const text =
      type === "summary_completion" ? questions.map((_, k) => ownGap(k + 1)).join(" ") : "";
    const headings = type === "matching_headings" ? headingsFor(questions.length) : [];
    return { ...fresh, questions, text, headings };
  });
}

/** Empty headings, more than there are paragraphs to match (7.4). */
function headingsFor(questions: number): string[] {
  return Array.from({ length: Math.max(4, questions + 1) }, () => "");
}

export function addHeading(work: Work, at: GroupAt): Work {
  return changeGroup(work, at, (group) => ({ ...group, headings: [...group.headings, ""] }));
}

export function changeHeading(work: Work, at: GroupAt, index: number, text: string): Work {
  return changeGroup(work, at, (group) => ({
    ...group,
    headings: changeAt(group.headings, index, () => text),
  }));
}

/** An answer pointing at a later item moves up one; one pointing at the removed item is cleared. */
function shiftedAnswer(
  answer: string,
  removed: number,
  id: (index: number) => string,
  at: (id: string) => number,
): string[] {
  const place = at(answer);
  if (place === removed) return [];
  return [place > removed ? id(place - 1) : answer];
}

/** Removes a heading; answers naming a later heading follow it, as numerals follow the order. */
export function removeHeading(work: Work, at: GroupAt, index: number): Work {
  return changeGroup(work, at, (group) => ({
    ...group,
    headings: removeAt(group.headings, index),
    questions: group.questions.map((question) => ({
      ...question,
      answers: question.answers.flatMap((answer) =>
        shiftedAnswer(answer, index, romanAt, romanIndex),
      ),
    })),
  }));
}

export { shiftedAnswer };
