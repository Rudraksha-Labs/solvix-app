import type { TestKind, TestModule } from "@/lib/test-format";

/**
 * The words of a Test on the Student side (glossary: Module, Express Mock, Module Mock). Pure,
 * safe in the browser. Sentence case; glossary words keep their capitals (DS-5).
 */

export const MODULE_NAMES: Readonly<Record<TestModule, string>> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};

export const KIND_NAMES: Readonly<Record<TestKind, string>> = {
  express: "Express Mock",
  module: "Module Mock",
};

/** The plural, as the allowance names it: "Express Mocks", "Module Mocks". */
export const KIND_PLURALS: Readonly<Record<TestKind, string>> = {
  express: "Express Mocks",
  module: "Module Mocks",
};

export const plural = (count: number, one: string, many: string): string =>
  `${String(count)} ${count === 1 ? one : many}`;

/** A figure as a Result shows it: "3 of 5", or "est. band 6.5" for an estimated Band Score. */
export function shownWords(
  shown:
    | { readonly kind: "score"; readonly right: number; readonly total: number }
    | { readonly kind: "band"; readonly band: number },
): string {
  if (shown.kind === "band") return `est. band ${shown.band.toFixed(1)}`;
  return `${String(shown.right)} of ${String(shown.total)}`;
}
