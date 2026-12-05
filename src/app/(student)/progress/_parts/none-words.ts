import type { ProgressFilter } from "@/lib/forms/progress";

import { moduleName } from "./words";

/** What an empty chart says (story 145), by the filters that emptied it. Pure. */

export const NONE = {
  standing: "Your first Module Mock shows where you stand.",
  weeks: "No weeks in this period.",
} as const;

export function noBandsWords(filter: ProgressFilter): string {
  return filter.kind === "express"
    ? "An Express Mock gives a score, not a Band Score, so there is nothing to draw here."
    : "No Module Mocks match these filters.";
}

export function noTypesWords(filter: ProgressFilter): string {
  return filter.module === "writing"
    ? "Writing has no Question Types. Its marks are under the Writing Criteria."
    : "No Reading or Listening answers match these filters.";
}

export function noCriteriaWords(filter: ProgressFilter): string {
  return filter.module === null || filter.module === "writing"
    ? "Your Criteria show once a Writing Module Mock is marked."
    : "The Criteria belong to Writing. Choose Writing or All to see them.";
}

export function noScoresWords(only: ProgressFilter["module"]): string {
  return only === null
    ? "No Express Mocks in this period."
    : `No Express Mocks in ${moduleName(only)} yet.`;
}
