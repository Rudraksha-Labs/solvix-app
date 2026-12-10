import { groupsOf, testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import {
  readableTest,
  recordingWords,
  type ReadableQuestion,
  type ReadableSection,
} from "./readable";

// Ticket 18: a Test's content as its page shows it to an Admin, with its accepted answers,
// explanations and whyNot reasons, every Module and every Question Type of the templates.

const FOLDERS = [...formatFolders("examples"), ...formatFolders("templates")];

function testOf(name: string): TestFile {
  const folder = FOLDERS.find((item) => item.name === name);
  const bytes = folder?.files["test.json"];
  if (bytes === undefined) throw new Error(`no ${name}`);
  return testFileSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
}

/** Every "why your answer is wrong" under a question. */
function reasonsOf(question: ReadableQuestion): readonly string[] {
  const onChoices = question.choices.flatMap((choice) => choice.whyNot ?? []);
  return [...question.whyNot, ...onChoices];
}

function questionsOf(sections: readonly ReadableSection[]): readonly ReadableQuestion[] {
  return sections.flatMap((section) => section.groups).flatMap((group) => group.questions);
}

describe("a Test's content in a readable form", () => {
  const QUESTIONED = FOLDERS.filter((folder) => !folder.name.startsWith("writing-"));
  it.each(QUESTIONED.map((folder) => [folder.name]))("shows every question of %s", (name) => {
    const sections = readableTest(testOf(name));
    expect(sections.length).toBeGreaterThan(0);
    const numbers = questionsOf(sections).map((question) => question.number);
    expect(numbers).toEqual(numbers.toSorted((a, b) => a - b));
    sections
      .flatMap((section) => section.groups)
      .forEach((group) => {
        expect(group.heading).toMatch(/^Questions? \d+/);
      });
    expect(questionsOf(sections).every((question) => question.answers.length > 0)).toBe(true);
  });

  it("shows a Reading passage's lettered paragraphs, answers, explanations and whyNot reasons", () => {
    const test = testOf("reading-express-rooftop-gardens");
    const sections = readableTest(test);
    expect(sections[0]?.heading).toMatch(/^Passage 1: /);
    expect(sections[0]?.paragraphs.map((paragraph) => paragraph.letter)).toContain("A");
    expect(
      questionsOf(sections).map((question) => [question.answers, question.explanation]),
    ).toEqual(
      groupsOf(test)
        .flatMap((group) => group.questions)
        .map((question) => [question.answers, question.explanation ?? null]),
    );
    const reasons = questionsOf(sections).flatMap(reasonsOf);
    expect(reasons.length).toBeGreaterThan(0);
  });

  it("marks the correct choices of a multiple choice question and keeps each wrong one's reason", () => {
    const test = testOf("reading-module-academic-reading-1");
    const choices = questionsOf(readableTest(test)).flatMap((question) => question.choices);
    expect(choices.some((choice) => choice.correct)).toBe(true);
    expect(choices.some((choice) => !choice.correct && choice.whyNot !== null)).toBe(true);
  });

  it("shows a matching group's options, answer and each wrong letter's reason (ticket 07)", () => {
    const groups = readableTest(testOf("reading-module")).flatMap((section) => section.groups);
    const information = groups.find((group) => group.heading.endsWith("Matching Information"));
    const features = groups.find((group) => group.heading.endsWith("Matching Features"));
    expect(information?.questions[0]?.answers).toEqual(["B"]);
    expect(information?.questions[0]?.whyNot).toEqual([
      "A: WHY A IS WRONG (OPTIONAL: ONE FOR EACH TEMPTING WRONG LETTER)",
    ]);
    expect(features?.choices.map((choice) => [choice.id, choice.correct])).toEqual([
      ["A", true],
      ["B", false],
      ["C", false],
    ]);
    expect(features?.questions[0]?.whyNot).toEqual([
      "B: WHY B IS WRONG (OPTIONAL: ONE FOR EACH TEMPTING WRONG LETTER)",
    ]);
  });

  it("leaves a Writing Test's tasks to their own view (ticket 28)", () => {
    expect(readableTest(testOf("writing-module-academic-writing-1"))).toEqual([]);
  });

  it("names each Listening part's recording and each Speaking part", () => {
    const listening = readableTest(testOf("listening-express-joining-the-library"));
    expect(listening[0]?.recording).toMatch(/^(Audio file|YouTube video) /);
    const speaking = readableTest(testOf("speaking-module-hometown-and-travel"));
    expect(speaking.map((part) => part.heading)).toEqual(["Part 1", "Part 2", "Part 3"]);
    expect(recordingWords(undefined)).toBeNull();
    expect(recordingWords({ youtube: "abcdefghijk" })).toBe("YouTube video abcdefghijk");
  });

  it("says where a Listening answer is heard as a time in the recording (ticket 26)", () => {
    const listening = readableTest(testOf("listening-express-joining-the-library"));
    expect(listening[0]?.groups[0]?.questions[0]?.source).toBe("At 0:08 in the recording");
    const reading = readableTest(testOf("reading-express-rooftop-gardens"));
    expect(reading[0]?.groups[0]?.questions[0]?.source).not.toMatch(/recording/);
  });

  it("keeps text exactly as typed, markup included", () => {
    const test = testOf("reading-express-rooftop-gardens");
    if (test.module !== "reading") throw new Error("not reading");
    const hostile = "<script>alert(1)</script>";
    const passage = test.reading.passages[0];
    if (passage === undefined) throw new Error("no passage");
    const changed: TestFile = {
      ...test,
      reading: { passages: [{ ...passage, title: hostile }] },
    };
    expect(readableTest(changed)[0]?.heading).toBe(`Passage 1: ${hostile}`);
  });
});
