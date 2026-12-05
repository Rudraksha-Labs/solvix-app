import type { TestKind } from "@/lib/test-format";
import { bandText } from "@/lib/forms/band-tables";
import { whenWords } from "@/lib/time/nepal";
import type { ListFigure, ResultRow } from "@/modules/results";

import { timeWords } from "../[attemptId]/words";
import { KIND_NAMES, KIND_PLURALS, MODULE_NAMES, plural } from "../../tests/_words/test-words";
import type { Filter } from "../../tests/_parts/view";

/**
 * The Results page's words (ticket 34; stories 137, 139 and 270; prototype: Results): sentence
 * case, the glossary's terms, and "estimate" beside every Band Score (DS-7).
 */
export const RESULTS = {
  title: "Results",
  intro: "Every mock you have finished, newest first. Press one to open it again.",
  filters: "Show Results for",
  noneTitle: "Your first Result is one mock away",
  noneText:
    "Every mock you finish gets its own Result here. An Express Mock takes about five minutes.",
  noneLink: "Find a test",
  estimate: "est. band",
  preparing: "Marking in progress",
  delayed: "Taking longer than usual",
  modelAnswer: "Model Answer",
  newer: "Newer",
  older: "Older",
} as const;

const moduleWords = (filter: Filter): string =>
  filter === "all" ? "" : ` in ${MODULE_NAMES[filter]}`;

/** "6 Results", "1 Result in Reading". */
export function countWords(total: number, filter: Filter): string {
  return `${plural(total, "Result", "Results")}${moduleWords(filter)}`;
}

/** "No Express Mocks yet.", "No Module Mocks in Writing yet." */
export function noneInBoxWords(kind: TestKind, filter: Filter): string {
  return `No ${KIND_PLURALS[kind]}${moduleWords(filter)} yet.`;
}

/** "Page 2 of 3". */
export function pageWords(page: number, pages: number): string {
  return `Page ${String(page)} of ${String(pages)}`;
}

/** The line under a row's title: "Express Mock · Today, 11:05 · 4 min". */
export function subWords(row: ResultRow, now: Date): string {
  return [KIND_NAMES[row.kind], whenWords(row.submittedAt, now), timeWords(row.secondsTaken)].join(
    " · ",
  );
}

/** What a row's figure says, for a screen reader as well as on screen. */
export function figureWords(figure: ListFigure): string {
  switch (figure.kind) {
    case "band":
      return `Estimated Band Score ${bandText(figure.band)}`;
    case "score":
      return `${String(figure.right)} of ${String(figure.total)}`;
    case "marking":
      return figure.state === "delayed" ? RESULTS.delayed : RESULTS.preparing;
    case "model-answer":
      return RESULTS.modelAnswer;
  }
}
