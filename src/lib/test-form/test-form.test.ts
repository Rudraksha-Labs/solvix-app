import { checkTest, testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import {
  addAnswer,
  addGroup,
  addHeading,
  addOption,
  addQuestion,
  addSection,
  blankListening,
  blankWork,
  changeGroupFields,
  changeGroupType,
  changeHeading,
  changeOption,
  changeParagraphs,
  changeQuestionFields,
  changePartTimes,
  changeRecording,
  changeTask,
  changeTop,
  changeWhyNot,
  checkWork,
  chooseAnswer,
  chooseParagraph,
  copyGroup,
  copyQuestion,
  copySection,
  formWords,
  KIND_CHOICE_PROBLEM,
  listeningLengths,
  fromTestFile,
  groupRanges,
  moveGroup,
  moveQuestion,
  moveSection,
  problemSection,
  questionTotal,
  removeAnswer,
  removeGroup,
  removeHeading,
  removeOption,
  removeQuestion,
  toggleAnswer,
  removeSection,
  sameValue,
  textWithNumbers,
  toTestFile,
  workCount,
  workSchema,
  type Work,
  type WorkGroup,
} from "./index";

/**
 * Ticket 29 (stories 215 to 225; ADR 0009): the entry form's work. It becomes a value of the
 * Standard Test Format that the same schema checks; every example the form can hold comes back
 * unchanged; numbers follow the order as things are added, copied, moved and removed.
 */

const EXAMPLES = formatFolders("examples").map((folder) => {
  const json = folder.files["test.json"];
  if (json === undefined) throw new Error(`${folder.name} has no test.json`);
  return {
    name: folder.name,
    test: testFileSchema.parse(JSON.parse(new TextDecoder().decode(json))),
  };
});
const TEMPLATES = formatFolders("templates").flatMap((folder) => {
  const json = folder.files["test.json"];
  if (json === undefined) return [];
  const raw: unknown = JSON.parse(new TextDecoder().decode(json));
  return [{ name: folder.name, raw }];
});

const NONE = new Set<string>();
const at = { section: 0, group: 0 };
const q = (question: number) => ({ ...at, question });

function groupOf(work: Work, section = 0, group = 0): WorkGroup {
  const holder =
    work.module === "reading" ? work.passages : work.module === "listening" ? work.parts : [];
  const found = holder[section]?.groups[group];
  if (found === undefined) throw new Error("no such group");
  return found;
}

function example(name: string): TestFile {
  const found = EXAMPLES.find((item) => item.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return found.test;
}

/** A whole Reading Express Test built only with the form's changes. */
function builtReading(): Work {
  let work = blankWork("reading", "express");
  work = changeTop(work, { title: "Rivers of the plain", minutes: 10 });
  work = changeParagraphs(work, 0, () => [
    "The river floods each spring.",
    "Farmers plant after the flood.",
  ]);
  if (work.module !== "reading") throw new Error("not reading");
  work = { ...work, passages: work.passages.map((passage) => ({ ...passage, title: "A river" })) };
  work = addGroup(work, 0, "true_false_not_given");
  work = changeQuestionFields(work, q(0), { prompt: "The river floods in spring.", source: "A" });
  work = chooseAnswer(work, q(0), "TRUE");
  work = addGroup(work, 0, "sentence_completion");
  work = changeQuestionFields(
    work,
    { section: 0, group: 1, question: 0 },
    { prompt: "Farmers plant after the ____.", explanation: "Paragraph B." },
  );
  const groupNow = groupOf(work, 0, 1);
  const question = groupNow.questions[0];
  if (question === undefined) throw new Error("no question");
  return addAnswer(work, { section: 0, group: 1, question: 0 }, "  the   flood ", question).work;
}

describe("the form's work and the Standard Test Format", () => {
  it.each(EXAMPLES.filter((item) => item.test.module !== "speaking"))(
    "opens the example $name in the form and gives it back unchanged",
    ({ test }) => {
      const work = fromTestFile(test);
      expect(work).not.toBeNull();
      if (work === null) return;
      expect(sameValue(toTestFile(work), test)).toBe(true);
      expect(checkWork(work, NONE).complete).toBe(true);
    },
  );

  it("does not open Speaking", () => {
    expect(fromTestFile(example("speaking-module-hometown-and-travel"))).toBeNull();
  });

  // Tickets 05 to 08 (decision 204): every Listening Question Type, "choose two" and word lists
  // included. Reading's Matching Sentence Endings is still Release 3, so its template stays shut.
  it("opens the Listening template, every Question Type, and gives it back unchanged", () => {
    const checked = checkTest(TEMPLATES.find((item) => item.name === "listening-module")?.raw);
    if (!checked.ok) throw new Error(checked.problems.join("; "));
    const work = fromTestFile(checked.test);
    expect(work).not.toBeNull();
    if (work === null) return;
    expect(sameValue(toTestFile(work), checked.test)).toBe(true);
  });

  it("does not open a Test with Matching Sentence Endings, still Release 3", () => {
    const checked = checkTest(TEMPLATES.find((item) => item.name === "reading-module")?.raw);
    expect(checked.ok && fromTestFile(checked.test)).toBe(null);
  });

  it("builds a whole Reading Express Test by hand that the format accepts and can publish", () => {
    const work = builtReading();
    const checked = checkWork(work, NONE);
    expect(checked).toMatchObject({ complete: true, problems: [] });
    expect(toTestFile(work)).toMatchObject({
      reading: { passages: [{ paragraphs: [{ letter: "A" }, { letter: "B" }] }] },
    });
    expect(JSON.stringify(toTestFile(work))).toContain('"answers":["the flood"]');
  });

  it.each([
    ["reading", "module", 3],
    ["listening", "module", 4],
    ["writing", "module", 2],
    ["reading", "express", 1],
    ["writing", "express", 1],
  ] as const)("starts a %s %s with its sections", (module, kind, sections) => {
    const work = blankWork(module, kind);
    expect(workSchema.safeParse(work).success).toBe(true);
    const holder =
      work.module === "reading"
        ? work.passages
        : work.module === "listening"
          ? work.parts
          : work.tasks;
    expect(holder).toHaveLength(sections);
    expect(checkWork(work, NONE).complete).toBe(false);
  });

  it("names what is missing in the form's words, with its place", () => {
    const problems = checkWork(blankWork("reading", "express"), NONE).problems;
    expect(problems).toContain("The title is missing or empty");
    expect(problems.some((line) => line.startsWith("Passage 1"))).toBe(true);
    expect(formWords('Question 7: no accepted answer: "answers" must be a list')).toBe(
      "Question 7: no accepted answer",
    );
    expect(formWords('Passage 1, group 2: "instruction" is missing or empty')).toBe(
      "Passage 1, group 2: the instruction is missing or empty",
    );
  });

  it("refuses work with unknown fields, wrong types or over-long text", () => {
    const work = blankWork("writing", "express");
    expect(workSchema.safeParse({ ...work, secret: 1 }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, minutes: "ten" }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, title: "x".repeat(201) }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, module: "speaking" }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, tasks: [{ task: 3 }] }).success).toBe(false);
  });
});

describe("numbers follow the order", () => {
  function twoPassages(): Work {
    let work = blankWork("reading", "module");
    work = addGroup(work, 0, "multiple_choice");
    work = addGroup(work, 1, "summary_completion");
    work = addQuestion(work, { section: 1, group: 0 });
    return addQuestion(work, { section: 1, group: 0 });
  }

  it("renumbers later passages and a summary's gaps when a question is added before them", () => {
    let work = twoPassages();
    expect(groupRanges(work)[1]).toEqual([{ from: 2, to: 3 }]);
    expect(textWithNumbers(groupOf(work, 1).text, 2)).toBe("{2} {3}");
    work = addQuestion(work, at);
    expect(groupRanges(work)[1]).toEqual([{ from: 3, to: 4 }]);
    expect(questionTotal(work)).toBe(4);
    expect(toTestFile(work)).toMatchObject({
      reading: { passages: [{}, { groups: [{ text: "{3} {4}" }] }, {}] },
    });
  });

  it("takes a removed summary question's gap out and moves later gaps up", () => {
    let work = twoPassages();
    work = addQuestion(work, { section: 1, group: 0 });
    work = removeQuestion(work, { section: 1, group: 0, question: 0 });
    expect(groupOf(work, 1).text).toBe("{#1} {#2}");
    expect(groupOf(work, 1).questions).toHaveLength(2);
  });

  it("adds, copies, moves and removes groups and questions", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "true_false_not_given");
    work = changeQuestionFields(work, q(0), { prompt: "first" });
    work = copyQuestion(work, q(0));
    work = changeQuestionFields(work, q(1), { prompt: "second" });
    work = moveQuestion(work, q(1), -1);
    expect(groupOf(work).questions.map((item) => item.prompt)).toEqual(["second", "first"]);
    work = addGroup(work, 0, "multiple_choice");
    work = copyGroup(work, at);
    work = moveGroup(work, { section: 0, group: 2 }, -1);
    expect(groupRanges(work)[0]).toEqual([
      { from: 1, to: 2 },
      { from: 3, to: 3 },
      { from: 4, to: 5 },
    ]);
    work = removeGroup(work, at);
    expect(questionTotal(work)).toBe(3);
    work = removeQuestion(work, { section: 0, group: 1, question: 0 });
    expect(questionTotal(work)).toBe(2);
  });

  it("does not move or copy a summary's gaps", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "summary_completion");
    work = addQuestion(addQuestion(work, at), at);
    expect(copyQuestion(work, q(0))).toEqual(work);
    expect(moveQuestion(work, q(1), -1)).toEqual(work);
  });

  it("adds, copies, moves and removes passages within the rule", () => {
    let work = blankWork("reading", "express");
    work = changeTop(work, { title: "T" });
    work = copySection(work, 0);
    work = addSection(work);
    work = addSection(work);
    expect(work.module === "reading" ? work.passages : []).toHaveLength(3);
    work = moveSection(work, 0, 1);
    work = removeSection(work, 2);
    expect(work.module === "reading" ? work.passages : []).toHaveLength(2);
  });

  it("keeps Task 1 first and Task 2 second when tasks move", () => {
    let work = blankWork("writing", "module");
    work = changeTask(work, 0, { text: "chart" });
    work = moveSection(work, 0, 1);
    expect(
      work.module === "writing" ? work.tasks.map((task) => [task.task, task.text]) : [],
    ).toEqual([
      [1, ""],
      [2, "chart"],
    ]);
  });
});

describe("the fields of each Question Type", () => {
  it("Multiple Choice: options, the correct one, and why each wrong one is wrong", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "multiple_choice");
    work = changeOption(work, q(0), 1, { text: "B text", whyNot: "Because." });
    work = chooseAnswer(work, q(0), "C");
    work = addOption(work, q(0));
    expect(groupOf(work).questions[0]?.options).toHaveLength(5);
    work = removeOption(work, q(0), 0);
    expect(groupOf(work).questions[0]?.answers).toEqual(["B"]);
    work = removeOption(work, q(0), 1);
    expect(groupOf(work).questions[0]?.answers).toEqual([]);
    work = removeOption(work, q(0), 0);
    expect(groupOf(work).questions[0]?.options).toHaveLength(3);
    expect(toTestFile(changeOption(work, q(0), 0, { whyNot: "No." }))).toMatchObject({
      reading: {
        passages: [
          {
            groups: [
              { questions: [{ options: [{ id: "A", whyNot: "No." }, { id: "B" }, { id: "C" }] }] },
            ],
          },
        ],
      },
    });
  });

  it("True / False / Not Given: the answer, and no reason kept for the correct choice", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "true_false_not_given");
    work = changeWhyNot(work, q(0), "FALSE", "It says so.");
    work = changeWhyNot(work, q(0), "NOT GIVEN", "");
    work = chooseAnswer(work, q(0), "FALSE");
    expect(groupOf(work).questions[0]?.whyNot).toEqual({ "NOT GIVEN": "" });
    work = changeWhyNot(work, q(0), "TRUE", "The passage says the opposite.");
    expect(toTestFile(work)).toMatchObject({
      reading: {
        passages: [
          {
            groups: [
              {
                questions: [
                  { answers: ["FALSE"], whyNot: { TRUE: "The passage says the opposite." } },
                ],
              },
            ],
          },
        ],
      },
    });
  });

  it("Matching Headings: headings, the paragraph and its heading follow removals", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "matching_headings");
    work = addHeading(work, at);
    work = changeHeading(work, at, 2, "Third");
    work = chooseParagraph(work, q(0), "B");
    work = chooseAnswer(work, q(0), "iii");
    expect(groupOf(work).questions[0]).toMatchObject({ prompt: "Paragraph B", source: "B" });
    work = removeHeading(work, at, 0);
    expect(groupOf(work).questions[0]?.answers).toEqual(["ii"]);
    expect(groupOf(work).headings).toHaveLength(4);
    work = removeHeading(work, at, 1);
    expect(groupOf(work).questions[0]?.answers).toEqual([]);
  });

  it("completion: accepted answers added once each and removed", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "sentence_completion");
    const question = () => {
      const found = groupOf(work).questions[0];
      if (found === undefined) throw new Error("no question");
      return found;
    };
    const first = addAnswer(work, q(0), "(the) engines", question());
    expect(first.outcome).toBe("added");
    work = first.work;
    expect(addAnswer(work, q(0), "(THE) engines", question()).outcome).toBe("twice");
    expect(addAnswer(work, q(0), "   ", question()).outcome).toBe("empty");
    work = changeGroupFields(work, at, { wordLimit: 3 });
    work = removeAnswer(work, q(0), 0);
    expect(groupOf(work)).toMatchObject({ wordLimit: 3, questions: [{ answers: [] }] });
  });

  it("changing the Question Type keeps the words and sets the answers again", () => {
    let work = addGroup(blankWork("reading", "express"), 0, "true_false_not_given");
    work = changeQuestionFields(work, q(0), { prompt: "A statement", explanation: "Why" });
    work = chooseAnswer(work, q(0), "TRUE");
    const sentence = changeGroupType(work, at, "sentence_completion");
    expect(groupOf(sentence)).toMatchObject({
      type: "sentence_completion",
      wordLimit: 2,
      questions: [{ prompt: "A statement", answers: [], explanation: "Why" }],
    });
    const summary = changeGroupType(work, at, "summary_completion");
    expect(groupOf(summary)).toMatchObject({ text: "{#1}", questions: [{ prompt: "" }] });
    expect(groupOf(changeGroupType(work, at, "matching_headings")).headings).toHaveLength(4);
  });

  it("Listening: one recording for the Test, from a file or a YouTube link (decision 204)", () => {
    let work = changeRecording(blankWork("listening", "express"), {
      source: "audio",
      audio: "listening-1.mp3",
    });
    work = changePartTimes(work, 0, { from: "0:05", to: "4:30" });
    const file = toTestFile(work);
    expect(file).toMatchObject({
      listening: {
        recording: { audio: "listening-1.mp3" },
        parts: [{ from: "0:05", to: "4:30" }],
      },
    });
    expect(file).not.toHaveProperty("minutes");
    expect(file).not.toHaveProperty("listening.checkMinutes");
    work = changeRecording(work, { source: "youtube", youtube: "" });
    expect(checkWork(work, NONE).problems).toContain(
      "The recording: paste the YouTube link and check it",
    );
  });

  it("Listening: each part's times, with the format's own reasons", () => {
    let work = changeRecording(blankWork("listening", "module"), { youtube: "dQw4w9WgXcQ" });
    work = changePartTimes(work, 0, { from: "0:00", to: "6:30" });
    work = changePartTimes(work, 1, { from: "6:00", to: "5:00" });
    const { problems } = checkWork(work, NONE);
    expect(problems.join(" | ")).toContain('Part 2: "to" must come after "from"');
    expect(problems.join(" | ")).toContain("Part 3: give the time the part starts");
  });

  it("Listening: reads a Test's recording and times back into the form", () => {
    const work = fromTestFile(example("listening-module-academic-listening-1"));
    if (work?.module !== "listening") throw new Error("not Listening");
    expect(work.recording).toMatchObject({ source: "youtube", youtube: "REPLACE_WITH_VIDEO_ID" });
    expect(work.parts.map((part) => [part.from, part.to])).toEqual([
      ["0:00", "6:30"],
      ["6:30", "13:00"],
      ["13:00", "20:30"],
      ["20:30", "28:15"],
    ]);
  });
});

describe("the count and where a problem is", () => {
  it("counts questions against the rule, and Writing tasks filled in", () => {
    expect(workCount(blankWork("reading", "module"))).toEqual({
      words: "0 of 40 questions",
      share: 0,
    });
    expect(workCount(builtReading())).toEqual({ words: "2 questions", share: null });
    const writing = changeTask(changeTask(blankWork("writing", "module"), 0, { text: "t" }), 0, {
      modelAnswer: "m",
    });
    expect(workCount(writing)).toEqual({ words: "1 of 2 tasks filled in", share: 0.5 });
  });

  it("finds the section of a problem by its place or its question", () => {
    let work = addGroup(blankWork("reading", "module"), 1, "true_false_not_given");
    work = addGroup(work, 2, "true_false_not_given");
    expect(problemSection(work, "Passage 3, group 1: x")).toBe(2);
    expect(problemSection(work, "Question 2: no accepted answer")).toBe(2);
    expect(problemSection(work, "The title is missing")).toBeNull();
    expect(problemSection(work, "Question 9: x")).toBeNull();
  });
});

// Ticket 04 (decision 204; spec stories 22 to 30): a Listening Test made in the form starts with
// its Test Kind open; the Admin chooses at the end.
describe("a Listening Test whose Test Kind is chosen at the end", () => {
  const open = (): Work => blankListening();

  it("starts open, as an Express file of one part to add up to four", () => {
    const work = open();
    expect(work).toMatchObject({ module: "listening", kind: "express", kindOpen: true });
    if (work.module !== "listening") throw new Error("not Listening");
    expect(work.parts).toHaveLength(1);
  });

  it("names the choice still to make among what is missing", () => {
    expect(checkWork(open(), new Set()).problems).toContain(KIND_CHOICE_PROBLEM);
  });

  it("counts the minutes of a Module Mock and of each Express Mock", () => {
    let work = addSection(open());
    work = changePartTimes(work, 0, { from: "0:00", to: "6:30" });
    work = changePartTimes(work, 1, { from: "6:30", to: "13:10" });
    if (work.module !== "listening") throw new Error("not Listening");
    // 6:30 and 6:40, each with its 30 seconds of checking time, rounded up (decision 215).
    expect(listeningLengths(work)).toEqual({ module: 15, express: [7, 8] });
  });

  it("counts nothing while a part has no good times", () => {
    const work = open();
    if (work.module !== "listening") throw new Error("not Listening");
    expect(listeningLengths(work)).toBeNull();
  });
});

// Tickets 05 to 08 (decision 204): making the Question Types brought forward in the form.
describe("the form's Question Types brought forward", () => {
  const listening = (): Work => blankWork("listening", "express");
  const g = { section: 0, group: 0 };
  const groupNow = (work: Work) => {
    const group = work.module === "listening" ? work.parts[0]?.groups[0] : undefined;
    if (group === undefined) throw new Error("no group");
    return group;
  };
  const formatGroup = (work: Work): Record<string, unknown> => {
    const listening: unknown = Reflect.get(toTestFile(work), "listening");
    const parts: unknown = Reflect.get(listening ?? {}, "parts");
    const groups: unknown = Array.isArray(parts) ? Reflect.get(parts[0] ?? {}, "groups") : [];
    const group: unknown = Array.isArray(groups) ? groups[0] : null;
    return typeof group === "object" && group !== null ? { ...group } : {};
  };

  it("puts a table's new gap in its last cell, numbered as the Test numbers it", () => {
    let work = addGroup(listening(), 0, "table_completion");
    work = addQuestion(addQuestion(work, g), g);
    expect(groupNow(work).table).toEqual({ head: ["", ""], rows: [["", "{#1} {#2}"]] });
    expect(formatGroup(work)["table"]).toEqual({ head: ["", ""], rows: [["", "{1} {2}"]] });
    work = removeQuestion(work, { ...g, question: 0 });
    expect(groupNow(work).table.rows).toEqual([["", "{#1}"]]);
  });

  it("puts a flow chart's new gap at the end of its last step", () => {
    let work = addGroup(listening(), 0, "flow_chart_completion");
    work = addQuestion(work, g);
    expect(groupNow(work).steps).toEqual(["", "{#1}"]);
    expect(formatGroup(work)["steps"]).toEqual(["", "{1}"]);
  });

  it("gives a word list its letters, and leaves it out when empty", () => {
    let work = addGroup(listening(), 0, "sentence_completion");
    expect(formatGroup(work)).not.toHaveProperty("wordList");
    work = changeGroupFields(work, g, { wordList: ["bank", "shop", "café"] });
    expect(formatGroup(work)["wordList"]).toEqual([
      { id: "A", text: "bank" },
      { id: "B", text: "shop" },
      { id: "C", text: "café" },
    ]);
  });

  it("marks two correct options for a choose-two question, and numbers it as two", () => {
    let work = addGroup(listening(), 0, "multiple_choice");
    work = changeGroupFields(addQuestion(work, g), g, { choose: 2 });
    work = toggleAnswer(work, { ...g, question: 0 }, "C", 2);
    work = toggleAnswer(work, { ...g, question: 0 }, "A", 2);
    work = toggleAnswer(work, { ...g, question: 0 }, "B", 2);
    expect(groupNow(work).questions[0]?.answers).toEqual(["A", "C"]);
    work = toggleAnswer(work, { ...g, question: 0 }, "A", 2);
    expect(groupNow(work).questions[0]?.answers).toEqual(["C"]);
    const out = formatGroup(work);
    expect(out["choose"]).toBe(2);
    const questions: unknown = out["questions"];
    const numbers: unknown[] = Array.isArray(questions)
      ? questions.map((question: unknown): unknown => Reflect.get(question ?? {}, "number"))
      : [];
    expect(numbers).toEqual([1, 3]);
    expect(questionTotal(work)).toBe(4);
  });

  it("gives a map its letters, named only where a name is written", () => {
    let work = addGroup(listening(), 0, "map_labelling");
    work = changeGroupFields(work, g, { image: "map.png" });
    expect(formatGroup(work)["options"]).toEqual(["A", "B", "C", "D", "E"].map((id) => ({ id })));
    expect(formatGroup(work)["image"]).toBe("map.png");
  });
});
