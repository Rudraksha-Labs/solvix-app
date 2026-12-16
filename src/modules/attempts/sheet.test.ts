import { answerNumbers, groupsOf, testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { listeningSheet, readingSheet, sheetFor, writingSheet } from "./sheet";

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

  it("gives a matching group its letters, never a wrong letter's reason (ticket 07)", () => {
    const template = READING.find(({ name }) => name === "reading-module");
    if (template === undefined) throw new Error("no reading-module template");
    const groups = readingSheet(template.test).passages.flatMap((passage) => passage.groups);
    const information = groups.find((group) => group.type === "matching_information");
    const features = groups.find((group) => group.type === "matching_features");
    expect(information?.letters?.map((letter) => letter.text)).toEqual(
      ["A", "B", "C", "D", "E"].map((letter) => `Paragraph ${letter}`),
    );
    expect(information?.lettersReusable).toBe(true);
    expect(features?.letters?.map((letter) => letter.id)).toEqual(["A", "B", "C"]);
    expect(JSON.stringify(groups)).not.toContain("IS WRONG");
    expect(groups.filter((group) => group.letters !== null)).toHaveLength(2);
  });

  it.each(READING)("$name keeps every question, in order", ({ test }) => {
    expect(sheetNumbersOf(readingSheet(test))).toEqual(numbersOf(test));
  });
});

/** Ticket 27: a Writing Test's sheet carries each task but never its Model Answer (story 127). */
const WRITING = [...formatFolders("examples"), ...formatFolders("templates")].flatMap((folder) => {
  const bytes = folder.files["test.json"];
  if (bytes === undefined) return [];
  const parsed = testFileSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
  return parsed.success && parsed.data.module === "writing"
    ? [{ name: folder.name, test: parsed.data }]
    : [];
});

describe("the sheet of a Writing Test", () => {
  it("is checked on an Express Test and a Module Test", () => {
    expect(WRITING.map(({ test }) => test.kind)).toEqual(
      expect.arrayContaining(["express", "module"]),
    );
  });

  it.each(WRITING)("$name carries each task but no Model Answer", ({ test }) => {
    const sheet = writingSheet(
      test,
      test.writing.tasks.map(() => "https://store.example/picture?signed"),
    );
    const sent = JSON.stringify(sheet);
    expect(sent).not.toContain('"modelAnswer"');
    for (const task of test.writing.tasks) {
      expect(sent).not.toContain(JSON.stringify(task.modelAnswer).slice(1, 60));
    }
    expect(sheet.tasks.map((task) => task.number)).toEqual(test.writing.tasks.map((_, i) => i + 1));
    expect(sheet.tasks.map((task) => task.text)).toEqual(test.writing.tasks.map((t) => t.text));
    expect(sheet.tasks.map((task) => task.minWords)).toEqual(
      test.writing.tasks.map((t) => t.minWords),
    );
  });

  it("gives a task's picture by its signed address only where the task has one", () => {
    const full = WRITING.find(({ test }) => test.kind === "module");
    if (full === undefined) throw new Error("A Writing Module example is missing.");
    const sheet = writingSheet(full.test, ["https://store.example/a?signed", null]);
    expect(sheet.tasks.map((task) => task.image)).toEqual(
      full.test.writing.tasks.map((task, index) =>
        task.image === undefined ? null : index === 0 ? "https://store.example/a?signed" : null,
      ),
    );
    expect(sheet.tasks.map((task) => task.name)).toEqual(["Task 1", "Task 2"]);
  });

  it("names no task in an Express Test, which has one", () => {
    const express = WRITING.find(({ test }) => test.kind === "express");
    if (express === undefined) throw new Error("A Writing Express example is missing.");
    expect(writingSheet(express.test, [null]).tasks.map((task) => task.name)).toEqual([null]);
  });
});

describe("any Test's sheet for a preview (ticket 29, story 225)", () => {
  const addressOf = (name: string | undefined) =>
    name === undefined ? null : `https://store.example/${name}?signed`;

  it("is the very sheet a Student gets, its files by their addresses", () => {
    for (const { test } of [...READING, ...WRITING]) {
      const expected =
        test.module === "reading"
          ? readingSheet(test, addressOf)
          : writingSheet(
              test,
              test.writing.tasks.map((task) => addressOf(task.image)),
            );
      expect(sheetFor(test, addressOf)).toEqual(expected);
    }
  });

  it("carries no answer, explanation or Model Answer", () => {
    for (const { test } of [...READING, ...WRITING]) {
      const sent = JSON.stringify(sheetFor(test, addressOf));
      expect(sent).not.toContain('"answers"');
      expect(sent).not.toContain('"explanation"');
      expect(sent).not.toContain('"modelAnswer"');
    }
  });
});

// Tickets 05 to 08 (decision 204): the Question Types brought forward, on the Listening template,
// which has each of them.
describe("the sheet of the new Question Types", () => {
  const template = [...formatFolders("templates")].find(
    (folder) => folder.name === "listening-module",
  );
  const parsed = testFileSchema.parse(
    JSON.parse(new TextDecoder().decode(template?.files["test.json"])),
  );
  if (parsed.module !== "listening") throw new Error("not Listening");
  const sheet = listeningSheet(parsed, null, (name) => (name === undefined ? null : `/f/${name}`));
  const groups = sheet.parts.flatMap((part) => part.groups);
  const ofType = (type: string) => groups.find((group) => group.type === type);

  it("carries no answer, explanation, reason or source", () => {
    const sent = JSON.stringify(sheet);
    for (const field of ['"answers"', '"explanation"', '"whyNot"', '"source"'])
      expect(sent).not.toContain(field);
  });

  it("gives a choose-two question its count and both its numbers (ticket 05)", () => {
    const choose = groups.find((group) => group.choose > 1);
    expect(choose?.choose).toBe(2);
    const question = choose?.questions[0];
    expect(question?.numbers).toEqual([question?.number, (question?.number ?? 0) + 1]);
    expect(groups.filter((group) => group.choose === 1).length).toBeGreaterThan(0);
  });

  it("gives a table its head and rows, and a flow chart its steps (ticket 07)", () => {
    expect(ofType("table_completion")?.table?.head.length).toBeGreaterThan(0);
    expect(ofType("table_completion")?.table?.rows.flat().join(" ")).toMatch(/\{\d+\}/);
    expect(ofType("flow_chart_completion")?.steps?.join(" ")).toMatch(/\{\d+\}/);
    expect(ofType("summary_completion")?.table).toBeNull();
  });

  it("gives a map its picture by address and its letters (ticket 08)", () => {
    const map = ofType("map_labelling");
    expect(map?.image).toMatch(/^\/f\//);
    expect(map?.letters?.length).toBeGreaterThan(2);
  });

  it("numbers every answer the Student gives, choose-two included", () => {
    const numbers = groups.flatMap((group) => group.questions.flatMap((q) => q.numbers));
    expect(numbers).toEqual(answerNumbers(parsed));
  });
});
