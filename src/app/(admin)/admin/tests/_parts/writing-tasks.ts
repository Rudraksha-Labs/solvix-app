import type { TestFile, WritingTask } from "@/lib/test-format";
import { countWords, WRITING_CRITERIA } from "@/lib/writing";

/**
 * A Writing Test's tasks as its page shows them to an Admin (ticket 28; story 221; prototype:
 * Admin, a Writing Test's page): each task's text, which Criteria apply and what they are, its
 * picture, the minimum, and the Model Answer with its word count against that minimum (README
 * section 8: a Model Answer is at least the minimum long). Plain text, shown as typed. Pure.
 */

export type ReadableTask = {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly criteria: string;
  readonly criteriaLine: string;
  readonly image: string | null;
  readonly minimum: string;
  readonly modelAnswer: readonly string[];
  readonly modelWords: string;
  /** The Model Answer is shorter than the words Students are asked for. */
  readonly short: boolean;
};

/** A text's paragraphs: one for each blank line. */
function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

function wordsLine(words: number, minimum: number): string {
  const count = `${String(words)} ${words === 1 ? "word" : "words"}`;
  return words < minimum
    ? `${count}: shorter than the ${String(minimum)} words Students are asked for.`
    : `${count}. Students are asked for at least ${String(minimum)}.`;
}

function taskOf(task: WritingTask, heading: string): ReadableTask {
  const words = countWords(task.modelAnswer);
  return {
    heading,
    paragraphs: paragraphsOf(task.text),
    criteria: `Task ${String(task.task)} Criteria`,
    criteriaLine: `Marked on: ${WRITING_CRITERIA[task.task].join(", ")}.`,
    image: task.image ?? null,
    minimum: `Students write at least ${String(task.minWords)} words.`,
    modelAnswer: paragraphsOf(task.modelAnswer),
    modelWords: wordsLine(words, task.minWords),
    short: words < task.minWords,
  };
}

/** Each task of a Writing Test; none for another Module. */
export function writingTasks(test: TestFile): readonly ReadableTask[] {
  if (test.module !== "writing") return [];
  return test.writing.tasks.map((task) =>
    taskOf(task, test.kind === "module" ? `Task ${String(task.task)}` : "The task"),
  );
}
