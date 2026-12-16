import { formatFolders } from "@tests/support/format-checker";

import { checkTestJson, expressTests, notesOn, type TestFile } from ".";
import { numberRuns } from "./notes";

// One line for the questions without an explanation (16 December 2026), and an Express Mock
// split from a file notes only its own questions.

const NOTE = 'no "explanation", so Max Students will see only the correct answer';

function withoutExplanations(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutExplanations);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "explanation")
      .map(([key, item]: [string, unknown]) => [key, withoutExplanations(item)]),
  );
}

function templateWithout(name: string) {
  const folder = formatFolders("templates").find((item) => item.name === name);
  const bytes = folder?.files["test.json"];
  if (bytes === undefined) throw new Error(`no template ${name}`);
  const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
  const checked = checkTestJson(
    new TextEncoder().encode(JSON.stringify(withoutExplanations(json))),
  );
  if (!checked.ok) throw new Error(checked.problems.join("; "));
  return checked.test;
}

describe("numbers said as runs", () => {
  it.each([
    [[5], "5"],
    [[1, 2], "1–2"],
    [[3, 1, 2, 5, 7, 8], "1–3, 5 and 7–8"],
    [[1, 3], "1 and 3"],
  ])("%j reads %s", (numbers, said) => {
    expect(numberRuns(numbers)).toBe(said);
  });
});

describe("the note on questions without an explanation", () => {
  it("is one line for the whole Test, not one for each question", () => {
    const notes = notesOn(templateWithout("listening-module")).filter((note) =>
      note.endsWith(NOTE),
    );
    // The template's question 12 picks two, so it uses 12 and 13.
    expect(notes).toEqual([`Questions 1–15: ${NOTE}`]);
  });

  it("names only an Express Mock's own questions", () => {
    const whole = templateWithout("listening-express");
    const [wholeLine] = notesOn(whole).filter((note) => note.endsWith(NOTE));
    const split = expressTests(whole);
    if (!split.ok) throw new Error(split.problems.join("; "));
    expect(split.tests.length).toBeGreaterThan(1);
    for (const test of split.tests) {
      const lines = notesOn(test).filter((note) => note.endsWith(NOTE));
      expect(lines).toHaveLength(1);
      expect(lines[0]).not.toBe(wholeLine);
    }
  });
});

describe("a Listening Express that starts past 1 (decision 210)", () => {
  /** The template's second Express Mock: one part whose numbers start past 1. */
  function second(): TestFile {
    const split = expressTests(templateWithout("listening-express"));
    const piece = split.ok ? split.tests[1] : undefined;
    if (piece === undefined) throw new Error("no second piece");
    return piece;
  }

  /** The Test checked again with its question numbers changed. */
  function checkedWith(test: TestFile, change: (number: number, index: number) => number) {
    let index = 0;
    const text = JSON.stringify(test, (key, value: unknown) =>
      key === "number" && typeof value === "number" ? change(value, index++) : value,
    );
    return checkTestJson(new TextEncoder().encode(text));
  }

  it("is accepted alone: its numbers run on from its first", () => {
    expect(checkedWith(second(), (number) => number).ok).toBe(true);
  });

  it("is refused when a number is skipped, naming where they must run on from", () => {
    const skipped = checkedWith(second(), (number, index) => (index === 0 ? number : number + 1));
    expect(skipped.ok ? "" : skipped.problems.join(" ")).toMatch(
      /must run on from \d+ with none skipped/,
    );
  });
});
