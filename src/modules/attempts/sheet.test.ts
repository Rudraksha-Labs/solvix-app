import { groupsOf, testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { readingSheet } from "./sheet";

/**
 * Ticket 19 (story 85): the sheet the browser receives carries no accepted answer, explanation,
 * `whyNot` reason or `source`, for every Reading example and template of the format. Ticket 22: a
 * Matching Headings question names its paragraph (its own prompt already says it), and no other
 * question does.
 */

const READING = [...formatFolders("examples"), ...formatFolders("templates")].flatMap((folder) => {
  const bytes = folder.files["test.json"];
  if (bytes === undefined) return [];
  const parsed = testFileSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
  return parsed.success && parsed.data.module === "reading"
    ? [{ name: folder.name, test: parsed.data }]
    : [];
});

/** Every explanation the Test holds, as it would appear in JSON. */
function explanationsOf(test: TestFile): readonly string[] {
  return groupsOf(test)
    .flatMap((group) => group.questions)
    .flatMap((question) =>
      question.explanation === undefined ? [] : [JSON.stringify(question.explanation)],
    );
}

function numbersOf(test: TestFile): readonly number[] {
  return groupsOf(test)
    .flatMap((group) => group.questions)
    .map((question) => question.number);
}

function sheetNumbersOf(sheet: ReturnType<typeof readingSheet>): readonly number[] {
  return sheet.passages
    .flatMap((passage) => passage.groups)
    .flatMap((group) => group.questions)
    .map((question) => question.number);
}

function sheetQuestionsOf(sheet: ReturnType<typeof readingSheet>) {
  return sheet.passages.flatMap((passage) => passage.groups).flatMap((group) => group.questions);
}

type Group = ReturnType<typeof groupsOf>[number];

const isHeadings = (group: Group): boolean => group.type === "matching_headings";

/** The paragraph letter the sheet should carry for each of a group's questions. */
function paragraphsOf(group: Group): readonly (string | null)[] {
  return group.questions.map((question) =>
    isHeadings(group) && "source" in question ? (question.source ?? null) : null,
  );
}

describe("the sheet of a Reading Test", () => {
  it("is checked on more than one Test", () => {
    expect(READING.length).toBeGreaterThan(1);
  });

  it.each(READING)("$name carries no answer, explanation, reason or source", ({ test }) => {
    const sent = JSON.stringify(readingSheet(test));
    for (const field of ['"answers"', '"explanation"', '"whyNot"', '"source"', '"modelAnswer"'])
      expect(sent).not.toContain(field);
    for (const explanation of explanationsOf(test)) expect(sent).not.toContain(explanation);
  });

  it.each(READING)(
    "$name names the paragraph of each Matching Headings question only",
    ({ test }) => {
      const shown = sheetQuestionsOf(readingSheet(test)).map((question) => question.paragraph);
      expect(shown).toEqual(groupsOf(test).flatMap(paragraphsOf));
    },
  );

  it("is checked on a Test with Matching Headings", () => {
    expect(READING.some(({ test }) => groupsOf(test).some(isHeadings))).toBe(true);
  });

  it.each(READING)("$name keeps every question, in order", ({ test }) => {
    expect(sheetNumbersOf(readingSheet(test))).toEqual(numbersOf(test));
  });
});
