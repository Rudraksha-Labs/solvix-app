import { chooseOf, groupsOf } from "./contents";
import { placeOf } from "./problems";
import type { TestFile } from "./schema";
import { wordCount } from "./words";

/**
 * Notes on a Test that is accepted (the checker's "note" lines): worth fixing, never blocking.
 * Missing files and later Releases are reasons it cannot be published, not notes.
 */

const LOOKS_LIKE_MARKUP =
  /<\s*\/?\s*(script|iframe|style|img|a|div|span|p|b|i|br)\b|javascript:|on\w+\s*=/i;

type Path = readonly (string | number)[];

/** Every text in the file with where it is. */
function textsIn(value: unknown, path: Path): { path: Path; text: string }[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (Array.isArray(value))
    return value.flatMap((item: unknown, index) => textsIn(item, [...path, index]));
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]: [string, unknown]) =>
    textsIn(item, [...path, key]),
  );
}

function markupNotes(test: TestFile): string[] {
  return textsIn(test, [])
    .filter((found) => LOOKS_LIKE_MARKUP.test(found.text))
    .map((found) => {
      const place = placeOf(test, found.path);
      const key = found.path.findLast((part) => typeof part === "string") ?? "text";
      const note = `"${key}" contains something that looks like HTML or a script; Solvix shows it as plain text, exactly as typed, so remove it`;
      return place === "" ? note : `${place}: ${note}`;
    });
}

/** Numbers as runs: [1, 2, 3, 5, 7, 8] reads "1–3, 5 and 7–8". */
export function numberRuns(numbers: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const number of [...numbers].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last !== undefined && number === last[1] + 1) last[1] = number;
    else runs.push([number, number]);
  }
  const said = runs.map(([from, to]) =>
    from === to ? String(from) : `${String(from)}–${String(to)}`,
  );
  return said.length < 2
    ? said.join("")
    : `${said.slice(0, -1).join(", ")} and ${said.at(-1) ?? ""}`;
}

/** One line for every question without an explanation, not one line each. */
function explanationNotes(test: TestFile): string[] {
  // A "choose two" question uses two numbers, and both are named.
  const missing = groupsOf(test).flatMap((group) =>
    group.questions
      .filter((question) => question.explanation === undefined)
      .flatMap((question) =>
        Array.from({ length: chooseOf(group) }, (_, step) => question.number + step),
      ),
  );
  if (missing.length === 0) return [];
  const which = `${missing.length === 1 ? "Question" : "Questions"} ${numberRuns(missing)}`;
  return [`${which}: no "explanation", so Max Students will see only the correct answer`];
}

function writingNotes(test: TestFile): string[] {
  if (test.module !== "writing") return [];
  return test.writing.tasks.flatMap((task, index) => {
    const place = `Task ${String(index + 1)}`;
    const words = wordCount(task.modelAnswer);
    return [
      words < task.minWords
        ? `${place}: the Model Answer has ${String(words)} words, fewer than the minimum of ${String(task.minWords)} it asks of Students`
        : "",
      task.task === 1 && test.kind === "module" && task.image === undefined
        ? `${place}: a Task 1 normally has an image: the chart, table, map, process or diagram`
        : "",
    ].filter((note) => note !== "");
  });
}

function speakingNotes(test: TestFile): string[] {
  if (test.module !== "speaking") return [];
  return test.speaking.parts.flatMap((part, index) => {
    const place = `Speaking part ${String(index + 1)}`;
    if (part.part === 2)
      return part.modelAnswer === undefined ? [`${place}: no Model Answer for the talk`] : [];
    return part.questions.flatMap((question, number) =>
      question.modelAnswer === undefined
        ? [`${place}, question ${String(number + 1)}: no Model Answer`]
        : [],
    );
  });
}

/** The notes on an accepted Test. */
export function notesOn(test: TestFile): string[] {
  return [
    ...markupNotes(test),
    ...explanationNotes(test),
    ...writingNotes(test),
    ...speakingNotes(test),
  ];
}
