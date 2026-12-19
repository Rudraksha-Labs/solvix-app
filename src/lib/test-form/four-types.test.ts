import { checkTest, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import {
  addAnswer,
  addGroup,
  addGroupOption,
  blankWork,
  changeGroupFields,
  changeGroupOption,
  changeGroupType,
  changeParagraphs,
  changeQuestionFields,
  changeTop,
  changeWhyNot,
  checkWork,
  chooseAnswer,
  fromTestFile,
  removeGroupOption,
  sameValue,
  toTestFile,
  workSchema,
  type Work,
  type WorkGroup,
} from "./index";

/**
 * Ticket 10 (stories 81 and 82): the entry form holds Matching Information, Matching Features
 * (its list), Short Answer and Diagram Label Completion (its picture), `whyNot` included. A Test
 * using them comes from the format into the form and back unchanged; one built by hand is a value
 * the format accepts.
 */

const FOUR = new Set([
  "matching_information",
  "matching_features",
  "short_answer",
  "diagram_label_completion",
]);

type Raw = Record<string, unknown>;

function template(name: string): Raw {
  const json = formatFolders("templates").find((folder) => folder.name === name)?.files[
    "test.json"
  ];
  const raw: unknown = JSON.parse(new TextDecoder().decode(json ?? new Uint8Array()));
  if (typeof raw !== "object" || raw === null) throw new Error(`no template ${name}`);
  return { ...raw };
}

function listOf(value: unknown): Raw[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) =>
    typeof item === "object" && item !== null ? [{ ...item }] : [],
  );
}

/** The template's groups of the four types in one section, their questions numbered from 1. */
function fourTypesOf(section: Raw): Raw[] {
  let number = 0;
  return listOf(section["groups"])
    .filter((group) => FOUR.has(String(group["type"])))
    .map((group) => ({
      ...group,
      questions: listOf(group["questions"]).map((question) => ({ ...question, number: ++number })),
    }));
}

function parsed(raw: unknown): TestFile {
  const checked = checkTest(raw);
  if (!checked.ok) throw new Error(checked.problems.join("\n"));
  return checked.test;
}

/** A Reading Express Test made of the reading-module template's third passage, four types only. */
function readingFixture(): TestFile {
  const raw = template("reading-module");
  const [passage] = listOf(Reflect.get(raw["reading"] ?? {}, "passages")).slice(2);
  if (passage === undefined) throw new Error("no third passage");
  const reading = { passages: [{ ...passage, groups: fourTypesOf(passage) }] };
  return parsed({ ...raw, kind: "express", minutes: 15, reading });
}

/** A Listening Express Test of the listening-module template's groups of the four types. */
function listeningFixture(): TestFile {
  const raw = template("listening-module");
  const parts = listOf(Reflect.get(raw["listening"] ?? {}, "parts"));
  const groups = fourTypesOf({ groups: parts.flatMap((part) => listOf(part["groups"])) });
  const recording: unknown = Reflect.get(raw["listening"] ?? {}, "recording");
  const listening = { recording, parts: [{ ...parts[0], groups }] };
  return parsed({ ...raw, kind: "express", listening });
}

const NONE = new Set<string>();
const TEXT: unknown = expect.any(String);
const at = { section: 0, group: 0 };
const q = (question: number) => ({ ...at, question });

function groupOf(work: Work, group = 0): WorkGroup {
  const holder =
    work.module === "reading" ? work.passages : work.module === "listening" ? work.parts : [];
  const found = holder[0]?.groups[group];
  if (found === undefined) throw new Error("no such group");
  return found;
}

/** The first group of the format value the work becomes. */
function groupOut(work: Work): unknown {
  const value = toTestFile(work);
  const holder: unknown = Reflect.get(value["reading"] ?? value["listening"] ?? {}, "passages");
  return listOf(listOf(holder)[0]?.["groups"])[0];
}

/** A Reading Express Test with a title and five paragraphs, ready for a group. */
function reading(): Work {
  const work = changeTop(blankWork("reading", "express"), { title: "Sleeper trains" });
  const letters = ["A", "B", "C", "D", "E"];
  const passage = changeParagraphs(work, 0, () => letters.map((letter) => `Paragraph ${letter}.`));
  if (passage.module !== "reading") return passage;
  return { ...passage, passages: passage.passages.map((item) => ({ ...item, title: "Trains" })) };
}

describe("a Test using the four types, from the format and back", () => {
  it.each([
    ["Reading", readingFixture],
    ["Listening", listeningFixture],
  ])("opens the %s template's groups in the form and gives them back unchanged", (_, make) => {
    const test = make();
    const work = fromTestFile(test);
    expect(work).not.toBeNull();
    if (work === null) return;
    expect(sameValue(toTestFile(work), test)).toBe(true);
    expect(workSchema.safeParse(work).success).toBe(true);
    expect(checkWork(work, NONE).complete).toBe(true);
  });

  it("keeps each type's own fields and the reasons for wrong letters", () => {
    const work = fromTestFile(readingFixture());
    expect(work).not.toBeNull();
    if (work === null) return;
    expect(groupOf(work, 0)).toMatchObject({
      type: "matching_information",
      optionsReusable: true,
      questions: [{ answers: ["B"], whyNot: { A: TEXT } }],
    });
    expect(groupOf(work, 1)).toMatchObject({
      type: "matching_features",
      options: [TEXT, TEXT, TEXT],
      questions: [{ answers: ["A"], whyNot: { B: TEXT } }],
    });
    expect(groupOf(work, 2)).toMatchObject({ wordLimit: 1, image: "passage-3-diagram.png" });
    expect(groupOf(work, 3)).toMatchObject({ type: "short_answer", wordLimit: 3 });
  });

  it("does not open a group whose list is lettered other than the form letters it", () => {
    const test = structuredClone(readingFixture());
    const group = test.module === "reading" ? test.reading.passages[0]?.groups[1] : undefined;
    if (group?.type === "matching_features")
      group.options = group.options.map((option) => ({ ...option, id: option.id.toLowerCase() }));
    expect(fromTestFile(test)).toBeNull();
  });

  it("still keeps out a Question Type of a later Release", () => {
    const later = parsed(template("reading-module"));
    expect(fromTestFile(later)).toBeNull();
  });
});

describe("Matching Information", () => {
  it("picks a paragraph's letter, says why other letters are wrong, and may reuse letters", () => {
    let work = addGroup(reading(), 0, "matching_information");
    expect(groupOf(work)).toMatchObject({ optionsReusable: true, wordLimit: null });
    work = changeQuestionFields(work, q(0), { prompt: "why the old cars went", source: "A" });
    work = changeWhyNot(work, q(0), "C", "C describes the new cars.");
    work = changeWhyNot(work, q(0), "A", "Dropped once A is the answer.");
    work = chooseAnswer(work, q(0), "A");
    work = changeGroupFields(work, at, { optionsReusable: false });
    expect(groupOut(work)).toEqual({
      type: "matching_information",
      instruction: TEXT,
      optionsReusable: false,
      questions: [
        {
          number: 1,
          prompt: "why the old cars went",
          answers: ["A"],
          source: "A",
          whyNot: { C: "C describes the new cars." },
        },
      ],
    });
    expect(checkWork(work, NONE)).toMatchObject({ complete: true, problems: [] });
  });

  it("is refused by the format with a reason for a letter that is not a paragraph", () => {
    let work = addGroup(reading(), 0, "matching_information");
    work = changeQuestionFields(work, q(0), { prompt: "a fact" });
    work = chooseAnswer(work, q(0), "B");
    work = changeWhyNot(work, q(0), "Z", "There is no paragraph Z.");
    expect(checkWork(work, NONE).problems.length).toBeGreaterThan(0);
  });
});

describe("Matching Features", () => {
  function features(): Work {
    let work = addGroup(reading(), 0, "matching_features");
    ["Dr Weber", "Prof. Menon", "Dr Hart"].forEach((text, index) => {
      work = changeGroupOption(work, at, index, text);
    });
    work = changeQuestionFields(work, q(0), { prompt: "Rhythm helps memory." });
    work = chooseAnswer(work, q(0), "C");
    return changeWhyNot(work, q(0), "D", "Dr D said otherwise.");
  }

  it("keeps its list lettered A, B, C, the answer and reasons following a removed item", () => {
    let work = addGroupOption(features(), at);
    work = changeGroupOption(work, at, 3, "Dr D");
    expect(groupOf(work).options).toEqual(["Dr Weber", "Prof. Menon", "Dr Hart", "Dr D"]);
    work = removeGroupOption(work, at, 0);
    expect(groupOf(work).options).toEqual(["Prof. Menon", "Dr Hart", "Dr D"]);
    expect(groupOf(work).questions[0]).toMatchObject({
      answers: ["B"],
      whyNot: { C: "Dr D said otherwise." },
    });
    work = removeGroupOption(work, at, 1);
    expect(groupOf(work).questions[0]?.answers).toEqual([]);
  });

  it("becomes a value the format accepts, with its options and reasons", () => {
    const work = changeWhyNot(addGroupOption(features(), at), q(0), "A", "Weber studied melody.");
    const filled = changeGroupOption(work, at, 3, "Dr D");
    expect(groupOut(filled)).toMatchObject({
      optionsReusable: true,
      options: [
        { id: "A", text: "Dr Weber" },
        { id: "B", text: "Prof. Menon" },
        { id: "C", text: "Dr Hart" },
        { id: "D", text: "Dr D" },
      ],
      questions: [
        { answers: ["C"], whyNot: { A: "Weber studied melody.", D: "Dr D said otherwise." } },
      ],
    });
    expect(checkWork(filled, NONE)).toMatchObject({ complete: true, problems: [] });
  });
});

describe("Short Answer and Diagram Label Completion", () => {
  it("Short Answer: a question, its word limit and accepted answers", () => {
    let work = addGroup(reading(), 0, "short_answer");
    expect(groupOf(work).wordLimit).toBe(3);
    work = changeQuestionFields(work, q(0), { prompt: "What is still too high?" });
    work = addAnswer(work, q(0), "ticket prices", groupOf(work).questions[0] ?? never()).work;
    expect(groupOut(work)).toEqual({
      type: "short_answer",
      instruction: TEXT,
      wordLimit: 3,
      questions: [{ number: 1, prompt: "What is still too high?", answers: ["ticket prices"] }],
    });
    expect(checkWork(work, NONE)).toMatchObject({ complete: true, problems: [] });
  });

  it("Diagram Label Completion: its picture by file name, a label per question", () => {
    let work = addGroup(reading(), 0, "diagram_label_completion");
    work = changeQuestionFields(work, q(0), { prompt: "Label 1" });
    work = addAnswer(work, q(0), "valve", groupOf(work).questions[0] ?? never()).work;
    expect(checkWork(work, NONE).problems).toContain("Passage 1, group 1: upload the picture");
    work = changeGroupFields(work, at, { image: "passage-1-diagram.png" });
    expect(groupOut(work)).toMatchObject({ wordLimit: 1, image: "passage-1-diagram.png" });
    expect(checkWork(work, NONE).problems).toEqual([
      "These files are missing: passage-1-diagram.png",
    ]);
    expect(checkWork(work, new Set(["passage-1-diagram.png"])).problems).toEqual([]);
  });

  it("changing to and from these types keeps the words and fits the new fields", () => {
    let work = addGroup(reading(), 0, "true_false_not_given");
    work = changeQuestionFields(work, q(0), { prompt: "Kept words" });
    const features = changeGroupType(work, at, "matching_features");
    expect(groupOf(features)).toMatchObject({
      options: ["", "", ""],
      optionsReusable: true,
      questions: [{ prompt: "Kept words", answers: [], whyNot: {} }],
    });
    const diagram = changeGroupType(features, at, "diagram_label_completion");
    expect(groupOf(diagram)).toMatchObject({ options: [], optionsReusable: null, image: "" });
  });

  it("keeps work saved before these fields existed", () => {
    const work = addGroup(reading(), 0, "sentence_completion");
    if (work.module !== "reading") return;
    const before = ({ type, instruction, wordLimit, text, headings, questions }: WorkGroup) => ({
      ...{ type, instruction, wordLimit, text, headings, questions },
    });
    const passages = work.passages.map((passage) => ({
      ...passage,
      groups: passage.groups.map(before),
    }));
    const kept = workSchema.safeParse({ ...work, passages });
    expect(kept.success).toBe(true);
    expect(kept.data?.module === "reading" ? kept.data.passages[0]?.groups[0] : null).toMatchObject(
      { options: [], image: "", optionsReusable: null },
    );
  });
});

function never(): never {
  throw new Error("no question");
}
