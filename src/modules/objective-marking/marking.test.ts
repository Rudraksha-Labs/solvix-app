import { answerNumbers, testFileSchema, type TestFile } from "@/lib/test-format";

import { answerMatches, markAnswers } from "./index";

/**
 * Ticket 19: the objective marker (spec, Marking Reading and Listening), pure and table-driven.
 * An answer is right when, trimmed, with spaces collapsed, in lower case and without a final full
 * stop, it equals one of the accepted answers treated the same way; brackets mark optional words.
 */

describe("an answer against the accepted answers", () => {
  it.each([
    ["B", ["B"], true],
    ["b", ["B"], true],
    ["  the   Library. ", ["the library"], true],
    ["library", ["(the) library"], true],
    ["the library", ["(the) library"], true],
    ["a library", ["(the) library"], false],
    ["solar power", ["(cheap) solar (power)"], true],
    ["cheap solar", ["(cheap) solar (power)"], true],
    ["neighbors", ["neighbours", "neighbors"], true],
    ["C", ["B"], false],
    ["", ["B"], false],
    ["   ", [" "], false],
    ["library..", ["library"], false],
  ])("%j against %j is %s", (given, accepted, right) => {
    expect(answerMatches(given, accepted)).toBe(right);
  });
});

const READING: TestFile = testFileSchema.parse({
  format: 2,
  module: "reading",
  kind: "express",
  title: "Markets",
  minutes: 5,
  reading: {
    passages: [
      {
        title: "Night markets",
        paragraphs: [{ letter: "A", text: "Night markets open after dark." }],
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [
              {
                number: 1,
                prompt: "When do night markets open?",
                options: [
                  { id: "A", text: "At dawn" },
                  { id: "B", text: "After dark" },
                  { id: "C", text: "At noon" },
                ],
                answers: ["B"],
              },
              {
                number: 2,
                prompt: "What is sold?",
                options: [
                  { id: "A", text: "Food" },
                  { id: "B", text: "Cars" },
                  { id: "C", text: "Houses" },
                ],
                answers: ["A"],
              },
            ],
          },
          {
            type: "true_false_not_given",
            instruction: "Choose TRUE, FALSE or NOT GIVEN.",
            questions: [
              { number: 3, prompt: "They open at dawn.", answers: ["FALSE"] },
              { number: 4, prompt: "They are loud.", answers: ["NOT GIVEN"] },
            ],
          },
          {
            type: "yes_no_not_given",
            instruction: "Choose YES, NO or NOT GIVEN.",
            questions: [
              { number: 5, prompt: "The writer likes them.", answers: ["YES"] },
              { number: 6, prompt: "The writer goes weekly.", answers: ["NOT GIVEN"] },
            ],
          },
        ],
      },
    ],
  },
});

describe("marking an Attempt's answers", () => {
  it("lists every question in order, right, wrong or unanswered", () => {
    expect(markAnswers(READING, { 1: "B", 2: "C" })).toEqual([
      { number: 1, answer: "B", right: true, reason: null },
      { number: 2, answer: "C", right: false, reason: null },
      { number: 3, answer: null, right: false, reason: null },
      { number: 4, answer: null, right: false, reason: null },
      { number: 5, answer: null, right: false, reason: null },
      { number: 6, answer: null, right: false, reason: null },
    ]);
  });

  it("marks every question of a group, not only Multiple Choice", () => {
    expect(markAnswers(READING, { 3: "false" })[2]).toEqual({
      number: 3,
      answer: "false",
      right: true,
      reason: null,
    });
  });

  // Ticket 20 (story 91): the choices of three are saved as the format's own value.
  it.each([
    [3, "FALSE", true],
    [3, "TRUE", false],
    [3, "NOT GIVEN", false],
    [4, "NOT GIVEN", true],
    [4, "FALSE", false],
    [5, "YES", true],
    [5, "NO", false],
    [6, "NOT GIVEN", true],
    [6, "NO", false],
  ])("marks question %i answered %j as right: %s", (number, answer, right) => {
    expect(markAnswers(READING, { [number]: answer }).find((q) => q.number === number)).toEqual({
      number,
      answer,
      right,
      reason: null,
    });
  });

  it("does not take NOT for NOT GIVEN", () => {
    expect(markAnswers(READING, { 4: "NOT" })[3]).toMatchObject({ right: false, reason: null });
  });

  it("has nothing to mark in a Writing Test", () => {
    const writing = testFileSchema.parse({
      format: 2,
      module: "writing",
      kind: "express",
      title: "Rivers",
      minutes: 20,
      writing: {
        tasks: [{ task: 2, text: "Discuss rivers.", minWords: 250, modelAnswer: "Rivers." }],
      },
    });
    expect(markAnswers(writing, {})).toEqual([]);
  });
});

// Ticket 22 (story 94): a Matching Headings answer is the chosen heading's id, compared like any
// other answer: one paragraph's heading is right only when it is that paragraph's heading.
describe("marking Matching Headings", () => {
  const HEADINGS = testFileSchema.parse({
    format: 2,
    module: "reading",
    kind: "express",
    title: "The bicycle",
    minutes: 20,
    reading: {
      passages: [
        {
          title: "The bicycle",
          paragraphs: [
            { letter: "A", text: "At first the bicycle was a toy for the wealthy." },
            { letter: "B", text: "Cyclists asked councils for smooth roads." },
          ],
          groups: [
            {
              type: "matching_headings",
              instruction: "Choose the correct heading for each paragraph.",
              headings: [
                { id: "i", text: "A short period of success" },
                { id: "ii", text: "Roads improved for a new kind of traveller" },
                { id: "iii", text: "From luxury to everyday transport" },
                { id: "iv", text: "Homes move further from work" },
              ],
              questions: [
                { number: 1, prompt: "Paragraph A", answers: ["iii"], source: "A" },
                { number: 2, prompt: "Paragraph B", answers: ["ii"], source: "B" },
              ],
            },
          ],
        },
      ],
    },
  });

  it.each([
    [1, "iii", true],
    [1, "ii", false],
    [1, "i", false],
    [1, "iv", false],
    [2, "ii", true],
    [2, "iii", false],
    [1, "From luxury to everyday transport", false],
  ])("marks paragraph question %i given %j as right: %s", (number, answer, right) => {
    expect(markAnswers(HEADINGS, { [number]: answer }).find((q) => q.number === number)).toEqual({
      number,
      answer,
      right,
      reason: null,
    });
  });

  it("marks each paragraph on its own, and a paragraph left empty as wrong", () => {
    expect(markAnswers(HEADINGS, { 1: "iii" }).map((q) => q.right)).toEqual([true, false]);
  });
});

// Ticket 07: a Matching Information or Matching Features answer is the chosen letter, right only
// when it is that statement's letter; a letter may be the answer to more than one statement.
describe("marking Matching Information and Matching Features", () => {
  const LETTERS = testFileSchema.parse({
    format: 2,
    module: "reading",
    kind: "express",
    title: "The bicycle",
    minutes: 20,
    reading: {
      passages: [
        {
          title: "The bicycle",
          paragraphs: [
            { letter: "A", text: "At first the bicycle was a toy for the wealthy." },
            { letter: "B", text: "Cyclists asked councils for smooth roads." },
            { letter: "C", text: "Workers began to live further away." },
          ],
          groups: [
            {
              type: "matching_information",
              instruction: "Which paragraph contains the following information?",
              optionsReusable: true,
              questions: [
                { number: 1, prompt: "a request for roads", answers: ["B"], whyNot: { A: "No." } },
                { number: 2, prompt: "a change in where people lived", answers: ["C"] },
                { number: 3, prompt: "who could pay for one", answers: ["A"] },
              ],
            },
            {
              type: "matching_features",
              instruction: "Match each statement with the correct person.",
              optionsReusable: true,
              options: [
                { id: "A", text: "Ana Ruiz" },
                { id: "B", text: "Ben Osei" },
                { id: "C", text: "Chen Li" },
              ],
              questions: [
                { number: 4, prompt: "Roads were improved.", answers: ["B"] },
                { number: 5, prompt: "Cycling grew in towns.", answers: ["B"] },
              ],
            },
          ],
        },
      ],
    },
  });

  it.each([
    [1, "B", true],
    [1, "A", false],
    [1, "Paragraph B", false],
    [2, "C", true],
    [2, "B", false],
    [4, "B", true],
    [4, "C", false],
    [4, "Ben Osei", false],
    [5, "B", true],
  ])("marks question %i given %j as right: %s", (number, answer, right) => {
    expect(markAnswers(LETTERS, { [number]: answer }).find((q) => q.number === number)).toEqual({
      number,
      answer,
      right,
      reason: null,
    });
  });

  it("marks a letter left empty as wrong", () => {
    expect(markAnswers(LETTERS, { 1: "B", 4: "B" }).map((q) => q.right)).toEqual([
      true,
      false,
      false,
      true,
      false,
    ]);
  });
});

// Ticket 08 (story 62): Short Answer is marked by the gap rules: case, spaces and a final full
// stop do not matter, bracketed words are optional, and an answer over the limit is wrong with
// its reason.
describe("marking Short Answer", () => {
  const SHORT = testFileSchema.parse({
    format: 2,
    module: "reading",
    kind: "express",
    title: "The bicycle",
    minutes: 20,
    reading: {
      passages: [
        {
          title: "The bicycle",
          paragraphs: [{ letter: "A", text: "Cyclists asked local councils for smooth roads." }],
          groups: [
            {
              type: "short_answer",
              instruction: "Answer the question. Write NO MORE THAN TWO WORDS.",
              wordLimit: 2,
              questions: [
                { number: 1, prompt: "What did cyclists ask for?", answers: ["(smooth) roads"] },
              ],
            },
          ],
        },
      ],
    },
  });

  it.each([
    ["smooth roads", true, null],
    ["Smooth  Roads.", true, null],
    ["roads", true, null],
    ["smooth paths", false, null],
    ["", false, null],
    ["very smooth roads", false, { kind: "word_limit", limit: 2 }],
  ])("marks %j as right: %s", (answer, right, reason) => {
    expect(markAnswers(SHORT, { 1: answer })[0]).toMatchObject({ right, reason });
  });
});

// Ticket 05 (decision 204; README 7.3): a "choose two" question uses two numbers; each is one
// mark, right when its letter is a correct option not already picked, in any order.
describe("a choose-two question", () => {
  const options = ["A", "B", "C", "D", "E"].map((id) => ({ id, text: `Option ${id}` }));
  const CHOOSE: TestFile = testFileSchema.parse({
    format: 2,
    module: "reading",
    kind: "express",
    title: "Choosing",
    minutes: 5,
    reading: {
      passages: [
        {
          title: "Two things",
          paragraphs: [{ text: "Two things are true." }],
          groups: [
            {
              type: "multiple_choice",
              choose: 2,
              instruction: "Choose TWO letters, A to E.",
              questions: [
                { number: 1, prompt: "Which TWO are true?", options, answers: ["B", "D"] },
              ],
            },
            {
              type: "multiple_choice",
              instruction: "Choose the correct letter.",
              questions: [{ number: 3, prompt: "One more?", options, answers: ["A"] }],
            },
          ],
        },
      ],
    },
  });

  const rights = (answers: Record<number, string>) =>
    markAnswers(CHOOSE, answers).map((item) => [item.number, item.right]);

  it.each([
    [{ 1: "B", 2: "D" }, true, true],
    [{ 1: "D", 2: "B" }, true, true],
    [{ 1: "B", 2: "C" }, true, false],
    [{ 1: "B", 2: "B" }, true, false],
    [{ 2: "D" }, false, true],
  ])("%j marks question 1 %s and question 2 %s", (answers, first, second) => {
    expect(rights({ ...answers, 3: "A" })).toEqual([
      [1, first],
      [2, second],
      [3, true],
    ]);
  });

  it("is counted in the answer numbers, two for the question", () => {
    expect(answerNumbers(CHOOSE)).toEqual([1, 2, 3]);
  });
});
