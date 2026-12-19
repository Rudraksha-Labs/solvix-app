import type { TestKind, TestModule } from "@/lib/test-format";
import type { Figure, Taken } from "@/modules/results";

import { KIND_PLURALS, MODULE_NAMES } from "../_words/test-words";

/**
 * The words of the Tests page (ticket 24; stories 60 to 68; prototype: Tests). Pure, so they are
 * tested on their own. Sentence case; glossary words keep their capitals (DS-5). A Band Score is
 * always called an estimate (DS-7).
 */

export const TESTS = {
  title: "Tests",
  intro: "Express Mocks take minutes. Module Mocks are the real exam length.",
  filters: "Show Tests for",
  all: "All",
  isNew: "New",
  takenBefore: "Taken before",
  again: "Take again to improve",
  noneLeft: "None left this month",
  later: "Coming soon",
  lastScore: "Last score",
  best: "best",
  noneYet: "No Tests here yet. New ones are on the way.",
  showAll: "Show all",
  noMatch: "No Tests match",
} as const;

export const BLURBS = {
  reading: "Passages and questions, 60 minutes in the real exam",
  listening: "A recording played once, about 30 minutes",
  writing: "Two tasks in 60 minutes",
  speaking: "Record your answers and get them marked.",
  full: "All four Modules in one sitting, with an Overall Band.",
} as const;

/** The "Show all" pop-up's title: "Reading Express Mocks" (decision 186). */
export function showAllTitle(module: TestModule, kind: TestKind): string {
  return `${MODULE_NAMES[module]} ${KIND_PLURALS[kind]}`;
}

/** "Taken", or "Taken 2 times" when more than once (story 64). */
export function takenWords(times: number): string {
  return times > 1 ? `Taken ${String(times)} times` : "Taken";
}

/** The figure a Result shows: "4 of 5", or "est. band 6.5" where the Result has a Band Score. */
export function figureWords(figure: Figure): string {
  if (figure.band !== null) return `est. band ${figure.band.toFixed(1)}`;
  return `${String(figure.right)} of ${String(figure.total)}`;
}

/** The last and best score, or null when the Result has no figure (a Writing Express Mock). */
export function scoreLine(taken: Taken): { last: string; best: string | null } | null {
  if (taken.last === null) return null;
  return {
    last: figureWords(taken.last),
    best: taken.best === null ? null : figureWords(taken.best),
  };
}

/** A box whose Tests have all been taken (story 62). */
export function allTakenWords(kind: TestKind): string {
  const one = kind === "express" ? "Express Mock" : "Module Mock";
  return `You have taken every ${one} here. Take one again below.`;
}

/** A box with no Tests yet. */
export function noTestsWords(kind: TestKind): string {
  return `No ${KIND_PLURALS[kind]} here yet. New ones are on the way.`;
}

/** A locked card's note: the Tier it comes with, from Settings (story 67). */
export function lockWords(comesWith: string | null): string {
  return comesWith === null ? "Not part of your Tier" : `With ${comesWith}`;
}

/** What that Tier gives, in one line, from Settings. */
export function givesWords(gives: readonly string[]): string {
  return gives.slice(0, 2).join(". ");
}

/** The locked card's name for a screen reader. */
export function lockedLabel(title: string, comesWith: string | null): string {
  return `${title}, Module Mock, locked: ${comesWith === null ? "not part of your Tier" : `comes with ${comesWith}`}`;
}
