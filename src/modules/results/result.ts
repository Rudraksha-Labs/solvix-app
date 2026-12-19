import type { Executor } from "@/lib/db";
import {
  type ListeningTest,
  type QuestionGroup,
  type QuestionType,
  type ReadingTest,
} from "@/lib/test-format";
import { finishedAttempt, type FinishedAttempt } from "@/modules/attempts";
import { attemptMarking } from "@/modules/marking";
import {
  bandFor,
  markGroups,
  type MarkedInGroup,
  type MarkedQuestion,
  type WrongReason,
} from "@/modules/objective-marking";

import { answerWords, correctWords, promptWords, whyWrongWords, type Question } from "./words";
import { writingResult, type WritingResult } from "./writing";

/**
 * The Result of a Reading or Listening Attempt (spec, What a Result shows, by Tier and kind;
 * stories 118 to 126, 135, 136 and 138). Which column applies is the entitlement copied into the
 * Attempt when it started, never the Student's Tier today; the band table is the one kept with
 * it; the Test is the version it was taken on. So a Result never changes. Explanations and the
 * reasons a choice is wrong are in it only when the copy includes them: nothing else reaches the
 * browser.
 */

export type ResultQuestion = {
  readonly number: number;
  readonly type: QuestionType;
  readonly prompt: string;
  /** The Student's answer in words, or null when they gave none. */
  readonly answer: string | null;
  readonly correctAnswer: string;
  readonly right: boolean;
  /** Why it is wrong where code can say: the word limit, on every Tier and kind (story 126). */
  readonly reason: WrongReason | null;
  /** "Why this is right" with where it is found (Max, Module Mocks): null when not included. */
  readonly explanation: { readonly text: string; readonly source: string | null } | null;
  /** "Why your answer is wrong" for the choice made, where the Test wrote one (Max). */
  readonly whyWrong: string | null;
};

export type TypeScore = {
  readonly type: QuestionType;
  readonly right: number;
  readonly total: number;
};

export type ReadingResult = {
  readonly state: "submitted";
  readonly attemptId: string;
  readonly testId: string;
  readonly title: string;
  readonly module: "reading" | "listening";
  readonly kind: "express" | "module";
  /** Earned on a Trial (from the copy). */
  readonly trial: boolean;
  readonly submittedAt: Date;
  readonly submittedBy: "student" | "clock";
  readonly secondsTaken: number;
  readonly score: { readonly right: number; readonly total: number };
  /** The estimated Band Score (Module Mocks whose copy includes it); never on an Express Mock. */
  readonly band: number | null;
  readonly byType: readonly TypeScore[] | null;
  /** Whether "Why this is right" and "Why your answer is wrong" are included. */
  readonly explanations: boolean;
  /** What the copy did not include, shown locked; never on an Express Mock (story 136). */
  readonly locked: {
    readonly band: boolean;
    readonly byType: boolean;
    readonly explanations: boolean;
  };
  readonly questions: readonly ResultQuestion[];
};

export type AttemptResult =
  { readonly state: "running"; readonly attemptId: string } | ReadingResult | WritingResult;

type Submitted = Extract<FinishedAttempt, { state: "submitted" }>;
type Objective = ReadingTest | ListeningTest;

/** Where the Test's own words go: only when the copy includes explanations (stories 123, 124). */
function explained(
  group: QuestionGroup,
  question: Question,
  mark: MarkedQuestion,
): Pick<ResultQuestion, "explanation" | "whyWrong"> {
  const { explanation } = question;
  const wrongChoice = mark.answer !== null && !mark.right;
  return {
    explanation:
      explanation === undefined ? null : { text: explanation, source: question.source ?? null },
    whyWrong: wrongChoice ? whyWrongWords(group, question, mark.answer) : null,
  };
}

const UNEXPLAINED = { explanation: null, whyWrong: null } as const;

function questionOf(
  group: QuestionGroup,
  question: Question,
  mark: MarkedQuestion,
  withWhy: boolean,
): ResultQuestion {
  return {
    // The mark's number: a "choose two" question gives a row for each of its numbers (ticket 05).
    number: mark.number,
    type: group.type,
    prompt: promptWords(group, question),
    answer: mark.answer === null ? null : answerWords(group, question, mark.answer),
    correctAnswer: correctWords(group, question),
    right: mark.right,
    reason: mark.reason,
    ...(withWhy ? explained(group, question, mark) : UNEXPLAINED),
  };
}

function questionsOf(
  marked: readonly MarkedInGroup[],
  withWhy: boolean,
): readonly ResultQuestion[] {
  return marked.map((item) => questionOf(item.group, item.question, item.marked, withWhy));
}

/** Right answers by Question Type, in the order the types first appear (story 122). */
function byTypeOf(questions: readonly ResultQuestion[]): readonly TypeScore[] {
  const scores = new Map<QuestionType, { right: number; total: number }>();
  for (const question of questions) {
    const score = scores.get(question.type) ?? { right: 0, total: 0 };
    scores.set(question.type, {
      right: score.right + (question.right ? 1 : 0),
      total: score.total + 1,
    });
  }
  return [...scores].map(([type, score]) => ({ type, ...score }));
}

/** What the copy includes on this kind of mock; an Express Mock includes neither (story 120). */
export function included(
  done: Submitted,
  test: Objective,
): { band: boolean; explanations: boolean } {
  const isModule = test.kind === "module";
  return {
    band: isModule && done.copy.result.bandScore,
    explanations: isModule && done.copy.result.explanations,
  };
}

export function resultOf(done: Submitted, test: Objective): ReadingResult {
  const has = included(done, test);
  const isModule = test.kind === "module";
  const questions = questionsOf(markGroups(test, done.answers), has.explanations);
  const right = questions.filter((question) => question.right).length;
  return {
    ...{ state: "submitted", attemptId: done.attemptId, testId: done.testId, title: test.title },
    ...{ module: test.module, kind: test.kind, trial: done.copy.trial },
    ...{ submittedAt: done.submittedAt, submittedBy: done.submittedBy },
    secondsTaken: Math.round((done.submittedAt.getTime() - done.startedAt.getTime()) / 1000),
    score: { right, total: questions.length },
    band: has.band && done.bandTable !== null ? bandFor(right, done.bandTable) : null,
    byType: has.band ? byTypeOf(questions) : null,
    explanations: has.explanations,
    locked: {
      band: isModule && !has.band,
      byType: isModule && !has.band,
      explanations: isModule && !has.explanations,
    },
    questions,
  };
}

/**
 * The Result of the Student's own Attempt (story 118): null for anyone else's, an unknown id, or
 * a Module whose Result is not built here; one still in progress says so.
 */
export async function attemptResult(
  db: Executor,
  input: { readonly studentId: string; readonly attemptId: string; readonly at?: Date },
): Promise<AttemptResult | null> {
  const done = await finishedAttempt(db, input);
  if (done === null || done.state === "running") return done;
  const { test } = done;
  if (test.module === "writing") {
    const marking = await attemptMarking(db, done.attemptId, input.at ?? new Date());
    return writingResult(done, test, marking);
  }
  if (test.module !== "reading" && test.module !== "listening") return null;
  return resultOf(done, test);
}
