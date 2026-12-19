import { testFileSchema, type TestFile } from "@/lib/test-format";

import { markAnswer, markAnswers } from "./index";

/**
 * Ticket 21 (stories 125 and 126): gap answers, marked as the real exam marks them. Pure and
 * table-driven: case, spacing, a final full stop, optional words, numbers both ways only where
 * both are listed, and the word limit. An answer over the limit is wrong with its reason; no
 * other reason is worked out (decision 104).
 */

const LIMIT_2 = { kind: "word_limit", limit: 2 } as const;

describe("a gap answer against its accepted answers and word limit", () => {
  it.each([
    // case, spacing and a final full stop never matter
    ["Neighbours", ["neighbours"], 2, true],
    ["  their   neighbours ", ["their neighbours"], 2, true],
    ["NEIGHBOURS.", ["neighbours"], 2, true],
    ["neighbours.", ["Neighbours."], 2, true],
    ["neighbours!", ["neighbours"], 2, false],
    ["neighbour", ["neighbours"], 2, false],
    // optional words in brackets
    ["library", ["(the) library"], 2, true],
    ["the library", ["(the) library"], 2, true],
    ["a library", ["(the) library"], 2, false],
    // numbers as words or digits only where both are listed
    ["8", ["8", "eight"], 1, true],
    ["eight", ["8", "eight"], 1, true],
    ["eight", ["8"], 1, false],
    ["8", ["eight"], 1, false],
    ["two weeks", ["two weeks", "fortnight"], 2, true],
    ["2 weeks", ["two weeks", "fortnight"], 2, false],
    // within the limit
    ["well-known writers", ["well-known writers"], 2, true],
    ["don't stop", ["don't stop"], 2, true],
    // a curly apostrophe or quote is the same as a straight one
    ["Broca’s area", ["Broca's area"], 2, true],
    ["Broca's area", ["Broca’s area"], 2, true],
    // nothing given
    ["", ["neighbours"], 2, false],
    ["   ", ["neighbours"], 2, false],
  ])("%j against %j with a limit of %i is right: %s", (given, accepted, limit, right) => {
    expect(markAnswer(given, accepted, limit)).toEqual({ right, reason: null });
  });

  it.each([
    ["their own neighbours", ["neighbours", "(their) neighbours"]],
    ["the city library staff", ["(the) library"]],
    ["one two three", ["one"]],
    ["very well-known writers", ["well-known writers"]],
  ])("%j is over the limit of 2, so it is wrong with the reason", (given, accepted) => {
    expect(markAnswer(given, accepted, 2)).toEqual({ right: false, reason: LIMIT_2 });
  });

  it("is wrong for the word limit even when the answer would otherwise match", () => {
    expect(markAnswer("the big old library", ["(the big old) library"], 2)).toEqual({
      right: false,
      reason: LIMIT_2,
    });
  });

  it("keeps the limit itself in the reason", () => {
    expect(markAnswer("tram lines", ["tram"], 1)).toEqual({
      right: false,
      reason: { kind: "word_limit", limit: 1 },
    });
  });

  it("gives no reason for a wrong answer within the limit (decision 104)", () => {
    expect(markAnswer("buses", ["tram"], 1)).toEqual({ right: false, reason: null });
  });

  it("has no word limit for a question with none", () => {
    expect(markAnswer("NOT GIVEN", ["NOT GIVEN"], null)).toEqual({ right: true, reason: null });
    expect(markAnswer("a b c d e f", ["B"], null)).toEqual({ right: false, reason: null });
  });
});

const GAPS: TestFile = testFileSchema.parse({
  format: 2,
  module: "reading",
  kind: "express",
  title: "Streets",
  minutes: 5,
  reading: {
    passages: [
      {
        title: "Streets for people",
        paragraphs: [{ letter: "A", text: "Trams once ran down the middle of every street." }],
        groups: [
          {
            type: "sentence_completion",
            wordLimit: 2,
            instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
            questions: [
              { number: 1, prompt: "Trams ran down the ____.", answers: ["(the) middle"] },
              { number: 2, prompt: "They served every ____.", answers: ["street"] },
            ],
          },
          {
            type: "summary_completion",
            wordLimit: 1,
            instruction: "Complete the summary. Choose ONE WORD ONLY from the passage.",
            text: "Growing {3} networks moved cyclists aside, and streets suited {4}.",
            questions: [
              { number: 3, answers: ["tram"] },
              { number: 4, answers: ["engines", "cars"] },
            ],
          },
          {
            type: "true_false_not_given",
            instruction: "Choose TRUE, FALSE or NOT GIVEN.",
            questions: [{ number: 5, prompt: "Trams were slow.", answers: ["NOT GIVEN"] }],
          },
        ],
      },
    ],
  },
});

describe("marking an Attempt with gap questions", () => {
  it("marks each gap by its own group's word limit and keeps the reason", () => {
    expect(
      markAnswers(GAPS, {
        1: "The middle.",
        2: "every single street",
        3: "tram lines",
        4: "Cars",
        5: "NOT GIVEN",
      }),
    ).toEqual([
      { number: 1, answer: "The middle.", right: true, reason: null },
      { number: 2, answer: "every single street", right: false, reason: LIMIT_2 },
      {
        number: 3,
        answer: "tram lines",
        right: false,
        reason: { kind: "word_limit", limit: 1 },
      },
      { number: 4, answer: "Cars", right: true, reason: null },
      { number: 5, answer: "NOT GIVEN", right: true, reason: null },
    ]);
  });

  it("gives no reason for an unanswered gap", () => {
    expect(markAnswers(GAPS, {})[0]).toEqual({
      number: 1,
      answer: null,
      right: false,
      reason: null,
    });
  });
});
