import { changeAt, copyAt, insertAt, moveAt, removeAt } from "./list";
import { MODULE_RULES, newPart, newPassage, newTask } from "./shapes";
import type { Work, WorkGroup, WorkPart, WorkPassage, WorkRecording, WorkTask } from "./work";

/**
 * Changing the Test's details and its passages, parts or tasks (stories 216, 217, 219, 221 and
 * 224): add, copy, move and remove a section, and change what it holds. A Module Mock may have at
 * most as many sections as its rule; an Express Mock the same, so an Admin can shape it freely
 * and the publishing rules say what is wrong.
 */

export type SectionMove = -1 | 1;

/** The details every Test has: title and length (a Listening Test's comes from its times). */
export type TopChange = {
  readonly title?: string;
  readonly minutes?: number | null;
};

export function changeTop(work: Work, change: TopChange): Work {
  return { ...work, ...change };
}

/** How many passages, parts or tasks the Test has. */
export function sectionCount(work: Work): number {
  if (work.module === "reading") return work.passages.length;
  if (work.module === "listening") return work.parts.length;
  return work.tasks.length;
}

/** Whether another passage, part or task may be added. */
export function canAddSection(work: Work): boolean {
  return sectionCount(work) < MODULE_RULES[work.module].sections;
}

type ListChange = <T>(items: readonly T[]) => T[];

function eachList(work: Work, change: ListChange): Work {
  if (work.module === "reading") return { ...work, passages: change(work.passages) };
  if (work.module === "listening") return { ...work, parts: change(work.parts) };
  return { ...work, tasks: renamedTasks(change(work.tasks)) };
}

/** Writing tasks keep Task 1 first and Task 2 second (README section 8). */
function renamedTasks(tasks: readonly WorkTask[]): WorkTask[] {
  if (tasks.length < 2) return [...tasks];
  return tasks.map((task, place) => ({ ...task, task: place === 0 ? 1 : 2 }));
}

export function addSection(work: Work): Work {
  if (!canAddSection(work)) return work;
  const at = sectionCount(work);
  if (work.module === "reading")
    return { ...work, passages: insertAt(work.passages, at, newPassage()) };
  if (work.module === "listening") return { ...work, parts: insertAt(work.parts, at, newPart()) };
  return { ...work, tasks: renamedTasks(insertAt(work.tasks, at, newTask(at, work.kind))) };
}

export function copySection(work: Work, index: number): Work {
  return canAddSection(work) ? eachList(work, (items) => copyAt(items, index)) : work;
}

export function moveSection(work: Work, index: number, by: SectionMove): Work {
  return eachList(work, (items) => moveAt(items, index, by));
}

export function removeSection(work: Work, index: number): Work {
  return eachList(work, (items) => removeAt(items, index));
}

export function changePassage(
  work: Work,
  index: number,
  change: (passage: WorkPassage) => WorkPassage,
): Work {
  return work.module === "reading"
    ? { ...work, passages: changeAt(work.passages, index, change) }
    : work;
}

export function changePart(work: Work, index: number, change: (part: WorkPart) => WorkPart): Work {
  return work.module === "listening"
    ? { ...work, parts: changeAt(work.parts, index, change) }
    : work;
}

export function changeTask(work: Work, index: number, change: Partial<WorkTask>): Work {
  if (work.module !== "writing") return work;
  return { ...work, tasks: changeAt(work.tasks, index, (task) => ({ ...task, ...change })) };
}

/** The Listening Test's one recording, changed (decision 204). */
export function changeRecording(work: Work, change: Partial<WorkRecording>): Work {
  if (work.module !== "listening") return work;
  return { ...work, recording: { ...work.recording, ...change } };
}

/** A Listening part's times in the recording, changed. */
export function changePartTimes(
  work: Work,
  index: number,
  change: Partial<Pick<WorkPart, "from" | "to">>,
): Work {
  return changePart(work, index, (part) => ({ ...part, ...change }));
}

/** The groups of a passage or part, changed. */
export function changeGroups(
  work: Work,
  index: number,
  change: (groups: readonly WorkGroup[]) => WorkGroup[],
): Work {
  if (work.module === "reading")
    return changePassage(work, index, (passage) => ({
      ...passage,
      groups: change(passage.groups),
    }));
  return changePart(work, index, (part) => ({ ...part, groups: change(part.groups) }));
}

/** A paragraph's text, a new paragraph, or one moved or removed (letters follow the order). */
export function changeParagraphs(
  work: Work,
  index: number,
  change: (paragraphs: readonly string[]) => string[],
): Work {
  return changePassage(work, index, (passage) => ({
    ...passage,
    paragraphs: change(passage.paragraphs),
  }));
}
