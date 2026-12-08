import { z } from "zod";

import { checkFolder, formatFolders } from "@tests/support/format-checker";

import {
  checkTest,
  checkTestJson,
  publishProblems,
  questionCount,
  sizeWords,
  testFileSchema,
  type TestCheck,
} from "./index";

/**
 * Ticket 17: the Standard Test Format as one schema (ADR 0009). The examples and templates are
 * accepted unchanged; every file the format's own checker refuses is refused here too, for the
 * same reason, in the checker's words.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = Exclude<Json, null | boolean | number | string | Json[]>;
const REMOVE = Symbol("remove");
type Change = { readonly path: readonly (string | number)[]; readonly value: Json | typeof REMOVE };

const EXAMPLES = formatFolders("examples");
const TEMPLATES = formatFolders("templates");
const encoder = new TextEncoder();

function exampleJson(name: string): Json {
  const folder = [...EXAMPLES, ...TEMPLATES].find((item) => item.name === name);
  if (folder?.files["test.json"] === undefined) throw new Error(`no example ${name}`);
  return z.json().parse(JSON.parse(new TextDecoder().decode(folder.files["test.json"])));
}

type Path = readonly (string | number)[];

function setInList(value: Json[], key: number, rest: Path, next: Json | typeof REMOVE): Json {
  const copy = [...value];
  if (rest.length === 0 && next === REMOVE) copy.splice(key, 1);
  else copy[key] = setAt(copy[key] ?? null, rest, next);
  return copy;
}

function setInObject(value: JsonObject, key: string, rest: Path, next: Json | typeof REMOVE): Json {
  const copy = { ...value };
  if (rest.length === 0 && next === REMOVE) Reflect.deleteProperty(copy, key);
  else copy[key] = setAt(copy[key] ?? null, rest, next);
  return copy;
}

function setAt(value: Json, path: Path, next: Json | typeof REMOVE): Json {
  const [key, ...rest] = path;
  if (key === undefined) return next === REMOVE ? null : next;
  if (Array.isArray(value))
    return typeof key === "number" ? setInList(value, key, rest, next) : value;
  if (typeof value !== "object" || value === null) return value;
  return setInObject(value, String(key), rest, next);
}

function changed(base: string, ...changes: Change[]): Json {
  return changes.reduce(
    (value, change) => setAt(value, change.path, change.value),
    exampleJson(base),
  );
}

const at = (path: readonly (string | number)[], value: Json | typeof REMOVE): Change => ({
  path,
  value,
});
const READING = "reading-express-rooftop-gardens";
const LISTENING = "listening-express-joining-the-library";
const WRITING = "writing-express-two-rivers";
const SPEAKING = "speaking-module-hometown-and-travel";
const R = ["reading", "passages", 0] as const;
const TEMPLATE_READING = "reading-module";
const MI = ["reading", "passages", 2, "groups", 0, "questions", 0, "whyNot"] as const;
const MF = ["reading", "passages", 2, "groups", 1, "questions", 0, "whyNot"] as const;
const L = ["listening", "parts", 0] as const;

function problemsOf(check: TestCheck): readonly string[] {
  return check.ok ? [] : check.problems;
}

describe("the examples and templates (README section 1)", () => {
  it.each(EXAMPLES.map((folder) => [folder.name, folder.files]))(
    "accepts the example %s unchanged",
    (_name, files) => {
      const check = checkTestJson(files["test.json"] ?? new Uint8Array());
      expect(problemsOf(check)).toEqual([]);
    },
  );

  it.each(TEMPLATES.map((folder) => [folder.name, folder.files]))(
    "accepts the template %s, with every Question Type its Module can have",
    (_name, files) => {
      expect(problemsOf(checkTestJson(files["test.json"] ?? new Uint8Array()))).toEqual([]);
    },
  );

  it("between them, uses every Question Type and every Module", () => {
    const checks = TEMPLATES.map((folder) =>
      checkTestJson(folder.files["test.json"] ?? new Uint8Array()),
    );
    const types = new Set(
      checks.flatMap((check) =>
        check.ok ? (JSON.stringify(check.test).match(/"type":"[a-z_]+"/g) ?? []) : [],
      ),
    );
    expect(types.size).toBe(14);
    expect(new Set(checks.map((check) => (check.ok ? check.test.module : "")))).toEqual(
      new Set(["reading", "listening", "writing", "speaking"]),
    );
  });

  it.each(EXAMPLES.map((folder) => [folder.name, folder.files]))(
    "gives %s the checker's verdict: accepted, or accepted as a Draft",
    (_name, files) => {
      const checker = checkFolder(files);
      const check = checkTestJson(files["test.json"] ?? new Uint8Array());
      if (!check.ok) throw new Error("refused");
      const reasons = publishProblems(check.test, new Set(Object.keys(files)));
      expect(reasons.length > 0 ? "ACCEPTED AS A DRAFT" : "ACCEPTED").toBe(checker.result);
    },
  );
});

/**
 * A refused file: its change and, rarely, the checker's lines that only follow from the first
 * problem (the checker reads on past a wrong value and complains again); every other checker
 * line must be given here too, word for word.
 */
const REFUSED: readonly (readonly [string, Json, RegExp?])[] = [
  ["an unknown format version", changed(READING, at(["format"], 3))],
  ["format written as text", changed(READING, at(["format"], "2"))],
  [
    "an unknown Module",
    changed(READING, at(["module"], "grammar")),
    /so it must not have a "reading" part/,
  ],
  ["an unknown Test Kind", changed(READING, at(["kind"], "mini"))],
  ["a missing title", changed(READING, at(["title"], REMOVE))],
  ["a blank title", changed(READING, at(["title"], "   "))],
  ["a title over 120 characters", changed(READING, at(["title"], "x".repeat(121)))],
  ["no minutes", changed(READING, at(["minutes"], REMOVE))],
  ["minutes of 0", changed(READING, at(["minutes"], 0))],
  ["minutes as a fraction", changed(READING, at(["minutes"], 4.5))],
  ["an unknown field at the top", changed(READING, at(["author"], "me"))],
  ["a mistyped field at the top", changed(READING, at(["titel"], "Rooftop"))],
  ["another Module's part", changed(READING, at(["listening"], { parts: [] }))],
  ["no content part", changed(READING, at(["reading"], REMOVE))],
  ["no passages", changed(READING, at(["reading", "passages"], []))],
  ["an unknown field in a passage", changed(READING, at([...R, "notes"], "x"))],
  ["a passage title too long", changed(READING, at([...R, "title"], "x".repeat(161)))],
  ["paragraph letters that skip", changed(READING, at([...R, "paragraphs", 2, "letter"], "F"))],
  ["two paragraphs with one letter", changed(READING, at([...R, "paragraphs", 1, "letter"], "A"))],
  ["a small paragraph letter", changed(READING, at([...R, "paragraphs", 0, "letter"], "a"))],
  ["a paragraph with no text", changed(READING, at([...R, "paragraphs", 0, "text"], ""))],
  ["a group with no questions", changed(READING, at([...R, "groups", 0, "questions"], []))],
  [
    "an unknown Question Type",
    changed(READING, at([...R, "groups", 0, "type"], "fill_in")),
    /^question numbers must run/,
  ],
  ["a group with no instruction", changed(READING, at([...R, "groups", 0, "instruction"], REMOVE))],
  ["a field of another type", changed(READING, at([...R, "groups", 0, "wordLimit"], 2))],
  [
    "a question with no answers",
    changed(READING, at([...R, "groups", 0, "questions", 0, "answers"], [])),
  ],
  [
    "a question without answers at all",
    changed(READING, at([...R, "groups", 0, "questions", 1, "answers"], REMOVE)),
    /^Question 2: the answer must be exactly one of/,
  ],
  [
    "an answer that is blank",
    changed(READING, at([...R, "groups", 0, "questions", 0, "answers"], [" "])),
  ],
  [
    "an answer in small letters",
    changed(READING, at([...R, "groups", 0, "questions", 0, "answers"], ["true"])),
  ],
  [
    "a Yes / No answer on True / False",
    changed(READING, at([...R, "groups", 0, "questions", 0, "answers"], ["YES"])),
  ],
  [
    "a whyNot for the right answer",
    changed(READING, at([...R, "groups", 0, "questions", 0, "whyNot"], { TRUE: "It is." })),
  ],
  [
    "a whyNot for an unknown choice",
    changed(READING, at([...R, "groups", 0, "questions", 0, "whyNot"], { MAYBE: "No." })),
  ],
  [
    "an empty explanation",
    changed(READING, at([...R, "groups", 0, "questions", 0, "explanation"], "")),
  ],
  [
    "a source that is not a letter",
    changed(READING, at([...R, "groups", 0, "questions", 0, "source"], "Z")),
  ],
  [
    "an unknown field on a question",
    changed(READING, at([...R, "groups", 0, "questions", 0, "hint"], "x")),
  ],
  [
    "options on a question that has none",
    changed(READING, at([...R, "groups", 0, "questions", 0, "options"], [])),
  ],
  [
    "duplicate question numbers",
    changed(READING, at([...R, "groups", 0, "questions", 1, "number"], 1)),
  ],
  [
    "skipped question numbers",
    changed(READING, at([...R, "groups", 1, "questions", 1, "number"], 9)),
  ],
  [
    "a question number that is text",
    changed(READING, at([...R, "groups", 0, "questions", 0, "number"], "1")),
  ],
  ["no word limit", changed(READING, at([...R, "groups", 1, "wordLimit"], REMOVE))],
  ["a word limit of 0", changed(READING, at([...R, "groups", 1, "wordLimit"], 0))],
  ["a word limit of 6", changed(READING, at([...R, "groups", 1, "wordLimit"], 6))],
  [
    "an answer longer than the word limit",
    changed(
      READING,
      at([...R, "groups", 1, "questions", 0, "answers"], ["their kind next door neighbours"]),
    ),
  ],
  [
    "a sentence with no gap",
    changed(READING, at([...R, "groups", 1, "questions", 0, "prompt"], "No gap here.")),
  ],
  [
    "a sentence with two gaps",
    changed(READING, at([...R, "groups", 1, "questions", 0, "prompt"], "A ____ and a ____.")),
  ],
  [
    "a word list and a word limit",
    changed(
      READING,
      at(
        [...R, "groups", 1, "wordList"],
        [
          { id: "A", text: "a" },
          { id: "B", text: "b" },
          { id: "C", text: "c" },
        ],
      ),
    ),
  ],
  [
    "a Question Type of Reading in Listening",
    changed(LISTENING, at([...L, "groups", 0, "type"], "true_false_not_given")),
  ],
  [
    "a Listening source that is not a time",
    changed(LISTENING, at([...L, "groups", 0, "questions", 0, "source"], "B")),
  ],
  ["checkMinutes over 15", changed(LISTENING, at(["listening", "checkMinutes"], 20))],
  ["no checkMinutes", changed(LISTENING, at(["listening", "checkMinutes"], REMOVE))],
  [
    "a recording that is a web link",
    changed(LISTENING, at([...L, "recording"], { audio: "https://example.com/a.mp3" })),
  ],
  [
    "a recording given two ways",
    changed(LISTENING, at([...L, "recording"], { audio: "a.mp3", youtube: "dQw4w9WgXcQ" })),
  ],
  [
    "a whole YouTube link",
    changed(LISTENING, at([...L, "recording"], { youtube: "https://youtu.be/dQw4w9WgXcQ" })),
  ],
  [
    "a recording that is a picture",
    changed(LISTENING, at([...L, "recording"], { audio: "library.png" })),
  ],
  ["no recording", changed(LISTENING, at([...L, "recording"], REMOVE))],
  [
    "a multiple choice answer not among the options",
    changed(LISTENING, at([...L, "groups", 0, "questions", 0, "answers"], ["D"])),
  ],
  [
    "two answers to a one-answer question",
    changed(LISTENING, at([...L, "groups", 0, "questions", 0, "answers"], ["A", "B"])),
  ],
  [
    "too few options",
    changed(
      LISTENING,
      at(
        [...L, "groups", 0, "questions", 0, "options"],
        [
          { id: "A", text: "a" },
          { id: "B", text: "b" },
        ],
      ),
    ),
  ],
  [
    "two options with one id",
    changed(LISTENING, at([...L, "groups", 0, "questions", 0, "options", 1, "id"], "A")),
  ],
  ["choose of 4", changed(LISTENING, at([...L, "groups", 0, "choose"], 4))],
  ["choose 2 with one answer", changed(LISTENING, at([...L, "groups", 0, "choose"], 2))],
  [
    "a summary gap missing",
    changed(LISTENING, at([...L, "groups", 1, "text"], "Quiet study room: on the {3} floor.")),
  ],
  [
    "a summary gap with no question",
    changed(LISTENING, at([...L, "groups", 1, "text"], "{3} {4} {5} {9}")),
  ],
  [
    "a prompt on a summary question",
    changed(LISTENING, at([...L, "groups", 1, "questions", 0, "prompt"], "x")),
  ],
  ["a writing task 3", changed(WRITING, at(["writing", "tasks", 0, "task"], 3))],
  ["minWords of 10", changed(WRITING, at(["writing", "tasks", 0, "minWords"], 10))],
  ["no Model Answer", changed(WRITING, at(["writing", "tasks", 0, "modelAnswer"], REMOVE))],
  [
    "a picture named with a folder",
    changed(WRITING, at(["writing", "tasks", 0, "image"], "pics/table.png")),
  ],
  [
    "a picture that is a recording",
    changed(WRITING, at(["writing", "tasks", 0, "image"], "table.mp3")),
  ],
  ["a picture with capitals", changed(WRITING, at(["writing", "tasks", 0, "image"], "Table.PNG"))],
  ["a Speaking part 4", changed(SPEAKING, at(["speaking", "parts", 0, "part"], 4))],
  ["a Speaking part twice", changed(SPEAKING, at(["speaking", "parts", 1, "part"], 1))],
  ["Speaking parts out of order", changed(SPEAKING, at(["speaking", "parts", 0, "part"], 3))],
  ["Speaking in format 1", changed(SPEAKING, at(["format"], 1))],
  [
    "a cue card with one point",
    changed(SPEAKING, at(["speaking", "parts", 1, "cueCard", "points"], ["one"])),
  ],
  ["questions in Part 2", changed(SPEAKING, at(["speaking", "parts", 1, "questions"], []))],
  [
    "a cue card in Part 1",
    changed(SPEAKING, at(["speaking", "parts", 0, "cueCard"], { topic: "x", points: ["a", "b"] })),
  ],
  [
    "a whyNot on Matching Information for the right letter",
    changed(TEMPLATE_READING, at(MI, { B: "It is." })),
  ],
  [
    "a whyNot on Matching Information for a letter not in the passage",
    changed(TEMPLATE_READING, at(MI, { Z: "No." })),
  ],
  [
    "a whyNot on Matching Features for the right option",
    changed(TEMPLATE_READING, at(MF, { A: "It is." })),
  ],
  [
    "a whyNot on Matching Features for an option not offered",
    changed(TEMPLATE_READING, at(MF, { D: "No." })),
  ],
  [
    "a whyNot on Sentence Completion",
    changed(READING, at([...R, "groups", 1, "questions", 0, "whyNot"], { A: "No." })),
  ],
  ["prepSeconds of 10", changed(SPEAKING, at(["speaking", "parts", 1, "prepSeconds"], 10))],
  ["a list, not an object", ["not", "a", "test"]],
];

describe("files the checker refuses (spec, Testing Decisions)", () => {
  const cases = REFUSED.map(([name, raw, following]) => ({ name, raw, following }));
  it.each(cases)("refuses $name for the checker's reason", ({ raw, following }) => {
    const text = JSON.stringify(raw);
    const checker = checkFolder({ "test.json": text });
    const check = checkTestJson(encoder.encode(text));
    expect(checker.result).toBe("REFUSED");
    expect(check.ok).toBe(false);
    const expected = checker.problems.filter((line) => !(following?.test(line) ?? false));
    expect(expected.length).toBeGreaterThan(0);
    expect(problemsOf(check)).toEqual(expect.arrayContaining(expected));
  });
});

describe("reading the file", () => {
  it("refuses a file that is not UTF-8, as the checker does", () => {
    const bytes = new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]);
    expect(checkFolder({ "test.json": bytes }).problems).toContain(
      "test.json must be saved as UTF-8 text",
    );
    expect(problemsOf(checkTestJson(bytes))).toEqual(["test.json must be saved as UTF-8 text"]);
  });

  it("refuses JSON with a mistake, saying what the reader found", () => {
    const problems = problemsOf(checkTestJson(encoder.encode('{\n  "format": 2,\n  "module": }')));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^this is not valid JSON: Unexpected token/);
  });

  it("lists every problem at once, naming the question", () => {
    const raw = changed(
      READING,
      at([...R, "groups", 0, "questions", 2, "answers"], []),
      at([...R, "groups", 1, "questions", 0, "number"], 2),
      at([...R, "paragraphs", 3, "letter"], "F"),
    );
    expect(problemsOf(checkTest(raw))).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Question 3: no accepted answer/),
        expect.stringMatching(/^question number 2 appears more than once/),
        expect.stringMatching(/^Passage 1: paragraph letters must run A, B, C/),
      ]),
    );
  });

  it("never repeats a field it does not know beyond naming it", () => {
    const problems = problemsOf(checkTest(changed(READING, at(["<script>"], "x"))));
    expect(problems).toEqual([expect.stringContaining('unknown field "<script>"')]);
  });
});

describe("what a checked Test holds", () => {
  it("keeps text exactly as typed, HTML included, and notes it", () => {
    const raw = changed(READING, at(["title"], "<b>Rooftop</b> gardens"));
    const check = checkTest(raw);
    if (!check.ok) throw new Error(check.problems.join("; "));
    expect(check.test.title).toBe("<b>Rooftop</b> gardens");
    expect(check.notes).toContain(
      '"title" contains something that looks like HTML or a script; Solvix shows it as plain text, exactly as typed, so remove it',
    );
  });

  it("counts a choose-two question as two numbers", () => {
    const raw = changed(
      LISTENING,
      at([...L, "groups", 0, "choose"], 2),
      at(
        [...L, "groups", 0, "questions"],
        [
          {
            number: 1,
            prompt: "Which TWO?",
            options: ["A", "B", "C", "D"].map((id) => ({ id, text: id })),
            answers: ["A", "C"],
          },
        ],
      ),
      at([...L, "groups", 1, "text"], "{3} {4} {5}"),
    );
    const check = checkTest(raw);
    if (!check.ok) throw new Error(check.problems.join("; "));
    expect(questionCount(check.test)).toBe(5);
    expect(sizeWords(check.test)).toBe("5 questions");
    expect(publishProblems(check.test, new Set(["library.mp3"]))).toEqual([
      "it uses Multiple Choice with more than one answer (Release 3), which Solvix can publish from that Release",
    ]);
  });

  it("holds a diagram's Test as a Draft naming its missing picture, and publishes it with it (ticket 09)", () => {
    const raw = changed(
      READING,
      at([...R, "groups", 1], {
        type: "diagram_label_completion",
        instruction: "Label the diagram. Write NO MORE THAN TWO WORDS for each answer.",
        wordLimit: 2,
        image: "roof.png",
        questions: [
          { number: 4, prompt: "Label 4", answers: ["drainage layer"] },
          { number: 5, prompt: "Label 5", answers: ["soil"] },
        ],
      }),
    );
    const check = checkTest(raw);
    if (!check.ok) throw new Error(check.problems.join("; "));
    expect(publishProblems(check.test, new Set())).toEqual(["these files are missing: roof.png"]);
    expect(publishProblems(check.test, new Set(["roof.png"]))).toEqual([]);
  });

  it("is one schema: the parsed value is the file itself", () => {
    const raw = exampleJson(WRITING);
    expect(testFileSchema.parse(raw)).toEqual(raw);
  });
});
