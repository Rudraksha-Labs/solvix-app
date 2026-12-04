import type { WritingTest } from "@/lib/test-format";
import { countWords } from "@/lib/writing";
import type { FinishedAttempt } from "@/modules/attempts";

/**
 * The Result of a Writing Attempt (ticket 27; stories 120 and 127; spec, What a Result shows, by
 * Tier and kind): for each task, what the Student wrote with its words, beside the Model Answer
 * uploaded with the Test, the only ideal answer Solvix shows. The same on every Tier: nothing is
 * read from the entitlement copy, nothing is locked, and an Express Mock has no Band Score. Built
 * only from a submitted Attempt, so the Model Answer never reaches the browser before. Marking,
 * on a Module Mock whose copy includes it, comes with ticket 31.
 */

export type WritingTaskResult = {
  /** The task's place in the Test, from 1. */
  readonly number: number;
  /** "Task 1" or "Task 2" in a Module Mock; null for an Express Mock's one task. */
  readonly name: string | null;
  /** The task as the Student read it. */
  readonly text: string;
  readonly minWords: number;
  /** What the Student wrote; empty when nothing was written. */
  readonly answer: string;
  readonly words: number;
  readonly modelAnswer: string;
};

export type WritingResult = {
  readonly state: "submitted";
  readonly attemptId: string;
  readonly testId: string;
  readonly title: string;
  readonly module: "writing";
  readonly kind: "express" | "module";
  readonly trial: boolean;
  readonly submittedAt: Date;
  readonly submittedBy: "student" | "clock";
  readonly secondsTaken: number;
  readonly tasks: readonly WritingTaskResult[];
};

type Submitted = Extract<FinishedAttempt, { state: "submitted" }>;

function tasksOf(test: WritingTest, answers: Submitted["answers"]): readonly WritingTaskResult[] {
  return test.writing.tasks.map((task, index) => {
    const answer = answers[index + 1] ?? "";
    return {
      number: index + 1,
      name: test.kind === "module" ? `Task ${String(task.task)}` : null,
      text: task.text,
      minWords: task.minWords,
      answer,
      words: countWords(answer),
      modelAnswer: task.modelAnswer,
    };
  });
}

export function writingResult(done: Submitted, test: WritingTest): WritingResult {
  return {
    ...{ state: "submitted", attemptId: done.attemptId, testId: done.testId, title: test.title },
    ...{ module: "writing", kind: test.kind, trial: done.copy.trial },
    ...{ submittedAt: done.submittedAt, submittedBy: done.submittedBy },
    secondsTaken: Math.round((done.submittedAt.getTime() - done.startedAt.getTime()) / 1000),
    tasks: tasksOf(test, done.answers),
  };
}
