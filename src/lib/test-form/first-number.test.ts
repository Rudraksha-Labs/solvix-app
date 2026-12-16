import { checkTestJson, expressTests, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { fromTestFile, groupRanges, toTestFile } from "./index";

// Decision 210: an Express Mock made from a later part of a recording keeps its question numbers
// (the recording says "questions 21 to 24"), and the form keeps them too.

/** The Listening Express template's second Express Mock: its numbers start past 1. */
function secondMock(): TestFile {
  const folder = formatFolders("templates").find((item) => item.name === "listening-express");
  const checked = checkTestJson(folder?.files["test.json"] ?? new Uint8Array());
  const split = checked.ok ? expressTests(checked.test) : null;
  const piece = split?.ok === true ? split.tests[1] : undefined;
  if (piece === undefined) throw new Error("no second Express Mock");
  return piece;
}

const firstOf = (test: TestFile): number =>
  test.module === "listening" ? (test.listening.parts[0]?.groups[0]?.questions[0]?.number ?? 0) : 0;

describe("an Express Mock that starts past question 1", () => {
  it("opens in the form with its first number, and the form shows its numbers from there", () => {
    const test = secondMock();
    const work = fromTestFile(test);
    expect(firstOf(test)).toBeGreaterThan(1);
    expect(work).toMatchObject({ module: "listening", firstNumber: firstOf(test) });
    expect(work === null ? 0 : groupRanges(work)[0]?.[0]?.from).toBe(firstOf(test));
  });

  it("is saved from the form exactly as it was: no number moves", () => {
    const test = secondMock();
    const work = fromTestFile(test);
    expect(work === null ? null : toTestFile(work)).toEqual(test);
  });
});

describe("a file that writes a default", () => {
  it('is held by the form when a group says "choose": 1, which means the same as none', () => {
    const folder = formatFolders("templates").find((item) => item.name === "listening-module");
    const text = new TextDecoder().decode(folder?.files["test.json"] ?? new Uint8Array());
    const written = text.replace(
      '"type": "multiple_choice",',
      '"type": "multiple_choice", "choose": 1,',
    );
    expect(written).not.toBe(text);
    const checked = checkTestJson(new TextEncoder().encode(written));
    expect(checked.ok && fromTestFile(checked.test) !== null).toBe(true);
  });
});

describe("Yes / No questions in Listening (decision 214)", () => {
  /** The template's Listening Module with its first part's questions as one group of this type. */
  function withGroup(type: string, answer: string): string {
    const folder = formatFolders("templates").find((item) => item.name === "listening-module");
    const text = new TextDecoder().decode(folder?.files["test.json"] ?? new Uint8Array());
    let part = 0;
    return JSON.stringify(JSON.parse(text), (key, value: unknown) => {
      if (key !== "groups" || part++ > 0) return value;
      const numbers = new Set<number>();
      JSON.stringify(value, (inner, item: unknown) => {
        if (inner === "number" && typeof item === "number") numbers.add(item);
        return item;
      });
      const questions = [...numbers]
        .sort((a, b) => a - b)
        .map((number) => ({ number, prompt: "A statement.", answers: [answer] }));
      return [{ type, instruction: "Write Y or N.", questions }];
    });
  }

  it.each([
    ["yes_no_not_given", "NO"],
    ["true_false_not_given", "TRUE"],
  ])("accepts %s in a Listening Test, and the form holds it", (type, answer) => {
    const checked = checkTestJson(new TextEncoder().encode(withGroup(type, answer)));
    expect(checked.ok ? [] : checked.problems).toEqual([]);
    expect(checked.ok && fromTestFile(checked.test) !== null).toBe(true);
  });
});
