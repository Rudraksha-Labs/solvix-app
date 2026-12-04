import type { WritingTest } from "@/lib/test-format";
import { countWords } from "@/lib/writing";
import type { FinishedAttempt } from "@/modules/attempts";
import type { MarkingView } from "@/modules/marking";

/**
 * The Result of a Writing Attempt (ticket 27; stories 120 and 127; spec, What a Result shows, by
 * Tier and kind): for each task, what the Student wrote with its words, beside the Model Answer
 * uploaded with the Test, the only ideal answer Solvix shows. The same on every Tier: nothing is
 * read from the entitlement copy, nothing is locked, and an Express Mock has no Band Score. Built
 * only from a submitted Attempt, so the Model Answer never reaches the browser before.
 *
 * Marking (ticket 31; stories 128 to 133 and 274): on a Module Mock whose copy includes Writing
 * Marking, the Marking as it stands (being prepared, delayed or ready); what the copy did not
 * include is locked. Never an AI-written answer: the Model Answer is the only ideal answer.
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
  /** The Marking, when the copy included it; null otherwise (and on every Express Mock). */
  readonly marking: MarkingView | null;
  /** What the copy did not include, shown locked; never on an Express Mock. */
  readonly locked: {
    /** Band Scores for each Criterion with the counted facts. */
    readonly marking: boolean;
    /** What went well and wrong under each Criterion, with quotes. */
    readonly detailed: boolean;
  };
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

function lockedOf(done: Submitted, test: WritingTest): WritingResult["locked"] {
  const depth = done.copy.result.writingMarking;
  const isModule = test.kind === "module";
  return { marking: isModule && depth === "none", detailed: isModule && depth !== "detailed" };
}

export function writingResult(
  done: Submitted,
  test: WritingTest,
  marking: MarkingView | null,
): WritingResult {
  return {
    ...{ state: "submitted", attemptId: done.attemptId, testId: done.testId, title: test.title },
    ...{ module: "writing", kind: test.kind, trial: done.copy.trial },
    ...{ submittedAt: done.submittedAt, submittedBy: done.submittedBy },
    secondsTaken: Math.round((done.submittedAt.getTime() - done.startedAt.getTime()) / 1000),
    tasks: tasksOf(test, done.answers),
    marking: test.kind === "module" ? marking : null,
    locked: lockedOf(done, test),
  };
}
