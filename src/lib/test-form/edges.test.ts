import { testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import {
  addQuestion,
  addSection,
  blankWork,
  changePart,
  changePassage,
  changeTask,
  copySection,
  fromTestFile,
  moveAt,
  removeQuestion,
  removeSection,
  romanAt,
  sameValue,
  sectionCount,
  sectionRange,
  textWithOwnGaps,
  type Work,
} from "./index";
import { copyAt, replaceAt } from "./list";
import { romanIndex } from "./numbers";

// Ticket 29: the edges of the form's work. Lists at their ends, numbers past the list of
// numerals, a section added past the rule, a change aimed at the wrong Module, and Tests the form
// cannot hold unchanged.

function example(name: string): TestFile {
  const json = formatFolders("examples").find((folder) => folder.name === name)?.files["test.json"];
  return testFileSchema.parse(JSON.parse(new TextDecoder().decode(json ?? new Uint8Array())));
}

describe("lists", () => {
  it("replaces, moves and copies by place, and leaves the list alone past its ends", () => {
    expect(replaceAt(["a", "b"], 1, "c")).toEqual(["a", "c"]);
    expect(moveAt(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveAt(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveAt(["a", "b"], 5, 1)).toEqual(["a", "b"]);
    expect(copyAt(["a"], 3)).toEqual(["a"]);
    expect(copyAt([{ n: 1 }], 0)).toEqual([{ n: 1 }, { n: 1 }]);
  });
});

describe("numbers", () => {
  it("names headings past the numerals by their number, and finds a numeral's place", () => {
    expect(romanAt(0)).toBe("i");
    expect(romanAt(99)).toBe("100");
    expect(romanIndex("iii")).toBe(2);
    expect(romanIndex("not one")).toBe(-1);
  });

  it("gives an empty section the numbers after the one before", () => {
    expect(sectionRange([], 13)).toEqual({ from: 14, to: 13 });
    expect(
      sectionRange(
        [
          { from: 1, to: 4 },
          { from: 5, to: 9 },
        ],
        0,
      ),
    ).toEqual({ from: 1, to: 9 });
  });

  it("keeps a gap of an earlier group as it is", () => {
    expect(textWithOwnGaps("{3} then {7}", 5)).toBe("{3} then {#3}");
  });
});

describe("sections", () => {
  it("adds no section past the rule of a Module Mock, nor copies one", () => {
    const full = blankWork("reading", "module");
    expect(addSection(full)).toBe(full);
    expect(copySection(full, 0)).toBe(full);
    expect(sectionCount(addSection(blankWork("listening", "express")))).toBe(2);
  });

  it("keeps Task 1 first when a Writing task is added or removed", () => {
    const one = blankWork("writing", "express");
    const two = addSection(one);
    expect(two.module === "writing" ? two.tasks.map((task) => task.task) : null).toEqual([1, 2]);
    const left = removeSection(two, 0);
    expect(left.module === "writing" ? left.tasks.map((task) => task.task) : null).toEqual([2]);
  });

  it("changes nothing when a change is aimed at another Module", () => {
    const reading = blankWork("reading", "express");
    const listening = blankWork("listening", "express");
    expect(changePart(reading, 0, (part) => part)).toBe(reading);
    expect(changeTask(listening, 0, { text: "x" })).toBe(listening);
    expect(changePassage(listening, 0, (passage) => passage)).toBe(listening);
  });
});

describe("a summary's gaps", () => {
  it("keeps the spaces the Admin typed at either end when a gap is removed", () => {
    const work: Work = {
      module: "reading",
      kind: "express",
      title: "",
      minutes: 10,
      passages: [
        {
          title: "",
          paragraphs: [""],
          groups: [
            {
              type: "summary_completion",
              instruction: "",
              wordLimit: 2,
              text: " Start {#1} end ",
              headings: [],
              options: [],
              optionsReusable: null,
              image: "",
              choose: 1,
              wordList: [],
              table: { head: [], rows: [] },
              steps: [],
              questions: [],
            },
          ],
        },
      ],
    };
    const at = { section: 0, group: 0 };
    const added = addQuestion(work, at);
    const removed = removeQuestion(removeQuestion(added, { ...at, question: 0 }), {
      ...at,
      question: 0,
    });
    const group = removed.module === "reading" ? removed.passages[0]?.groups[0] : undefined;
    expect(group?.text.startsWith(" ")).toBe(true);
    expect(group?.text).not.toContain("{#");
  });
});

describe("Tests the form cannot hold unchanged", () => {
  it("leaves out Speaking", () => {
    expect(fromTestFile(example("speaking-module-hometown-and-travel"))).toBeNull();
  });

  /** The example with its first group's Question Type changed to one of a later Release. */
  function withLaterType(name: string, type: string): TestFile {
    const test = structuredClone(example(name));
    const groups =
      test.module === "reading"
        ? test.reading.passages[0]?.groups
        : test.module === "listening"
          ? test.listening.parts[0]?.groups
          : undefined;
    const [group] = groups ?? [];
    if (group !== undefined) Object.assign(group, { type });
    return test;
  }

  it("leaves out a group it cannot give back unchanged (its fields are another type's)", () => {
    expect(
      fromTestFile(withLaterType("reading-express-rooftop-gardens", "table_completion")),
    ).toBeNull();
    expect(
      fromTestFile(withLaterType("listening-express-joining-the-library", "map_labelling")),
    ).toBeNull();
  });
});

describe("comparing values of the format", () => {
  it("compares field for field in any order, and tells lists and objects apart", () => {
    expect(sameValue({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(sameValue([1, 2], [1])).toBe(false);
    expect(sameValue([1], { 0: 1 })).toBe(false);
    expect(sameValue({ 0: 1 }, [1])).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameValue({ a: 1 }, null)).toBe(false);
    expect(sameValue("x", "x")).toBe(true);
  });
});
