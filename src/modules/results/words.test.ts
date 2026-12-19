import type { QuestionGroup } from "@/lib/test-format";

import { answerWords, correctWords, promptWords, whyWrongWords } from "./words";

// Ticket 23: a question of a Result in words, for each Release 1 Question Type; ticket 07 adds
// Matching Information and Matching Features.

const HEADINGS: QuestionGroup = {
  type: "matching_headings",
  instruction: "Choose the correct heading for each paragraph.",
  headings: [
    { id: "i", text: "A short period of success" },
    { id: "ii", text: "Roads improved", whyNot: "Roads come later, in paragraph D." },
    { id: "iii", text: "From luxury to everyday transport" },
  ],
  questions: [{ number: 1, prompt: "Paragraph A", answers: ["iii"], source: "A" }],
};

const SUMMARY: QuestionGroup = {
  type: "summary_completion",
  instruction: "Complete the summary. Choose ONE WORD ONLY from the passage.",
  wordLimit: 1,
  text: "Growing {3} networks moved cyclists aside.",
  questions: [{ number: 3, answers: ["tram", "(the) trams"] }],
};

const YES_NO: QuestionGroup = {
  type: "yes_no_not_given",
  instruction: "Do the statements agree with the writer's views?",
  questions: [{ number: 5, prompt: "Cycling is safe.", answers: ["NO"], whyNot: { YES: "Why." } }],
};

const TABLE: QuestionGroup = {
  type: "table_completion",
  instruction: "Complete the table. Choose ONE WORD ONLY from the passage.",
  wordLimit: 1,
  table: { head: ["Town", "Goods"], rows: [["Ashby", "{7}"]] },
  questions: [{ number: 7, answers: ["wool"] }],
};

const WORD_LIST: QuestionGroup = {
  type: "summary_completion",
  instruction: "Complete the summary using the list of words, A to C.",
  text: "Traders sold {8}.",
  wordList: [
    { id: "A", text: "wool" },
    { id: "B", text: "fish", whyNot: "Fish came later." },
    { id: "C", text: "salt" },
  ],
  questions: [{ number: 8, answers: ["A"] }],
};

const INFORMATION: QuestionGroup = {
  type: "matching_information",
  instruction: "Which paragraph contains the following information?",
  questions: [
    {
      number: 9,
      prompt: "a request for smoother roads",
      answers: ["B"],
      whyNot: { A: "Paragraph A is about who first owned bicycles." },
    },
  ],
};

const FEATURES: QuestionGroup = {
  type: "matching_features",
  instruction: "Match each statement with the correct person.",
  options: [
    { id: "A", text: "Ana Ruiz" },
    { id: "B", text: "Ben Osei" },
    { id: "C", text: "Chen Li" },
  ],
  questions: [
    {
      number: 10,
      prompt: "Roads were improved.",
      answers: ["C"],
      whyNot: { B: "Osei wrote about trams, not roads." },
    },
  ],
};

const question = (group: QuestionGroup) => {
  const [first] = group.questions;
  if (first === undefined) throw new Error("no question");
  return first;
};

describe("a Result's question in words", () => {
  it.each([
    [HEADINGS, "Paragraph A", "iii. From luxury to everyday transport"],
    [SUMMARY, "Growing …… networks moved cyclists aside.", "tram or (the) trams"],
    [YES_NO, "Cycling is safe.", "No"],
    [TABLE, "Ashby · Goods: ……", "wool"],
    [WORD_LIST, "Traders sold …….", "A. wool"],
    [INFORMATION, "a request for smoother roads", "Paragraph B"],
    [FEATURES, "Roads were improved.", "C. Chen Li"],
  ])("says the prompt and the correct answer %#", (group, prompt, correct) => {
    expect(promptWords(group, question(group))).toBe(prompt);
    expect(correctWords(group, question(group))).toBe(correct);
  });

  it("says each accepted answer once, however its apostrophe is typed", () => {
    const [first] = SUMMARY.questions;
    if (first === undefined) throw new Error("no question");
    const both = { ...first, answers: ["Broca's area", "Broca’s area", "Broca's", "Broca’s"] };
    expect(correctWords(SUMMARY, both)).toBe("Broca's area or Broca's");
  });

  it("says a chosen heading with its text, and a choice not on the list as given", () => {
    expect(answerWords(HEADINGS, question(HEADINGS), "ii")).toBe("ii. Roads improved");
    expect(answerWords(HEADINGS, question(HEADINGS), "vii")).toBe("vii");
    expect(answerWords(YES_NO, question(YES_NO), "NOT GIVEN")).toBe("Not given");
  });

  it("gives the reason written for a wrong choice, and none where nothing was written", () => {
    expect(whyWrongWords(HEADINGS, question(HEADINGS), "ii")).toBe(
      "Roads come later, in paragraph D.",
    );
    expect(whyWrongWords(HEADINGS, question(HEADINGS), "i")).toBeNull();
    expect(whyWrongWords(YES_NO, question(YES_NO), "YES")).toBe("Why.");
    expect(whyWrongWords(YES_NO, question(YES_NO), "NOT GIVEN")).toBeNull();
    expect(whyWrongWords(SUMMARY, question(SUMMARY), "bus")).toBeNull();
    expect(whyWrongWords(WORD_LIST, question(WORD_LIST), "B")).toBe("Fish came later.");
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "gives no reason for a typed answer %j that names a built-in (security review)",
    (given) => {
      expect(whyWrongWords(INFORMATION, question(INFORMATION), given)).toBeNull();
      expect(whyWrongWords(YES_NO, question(YES_NO), given)).toBeNull();
      expect(whyWrongWords(HEADINGS, question(HEADINGS), given)).toBeNull();
    },
  );

  it("says a chosen letter with its text, and its reason when wrong (ticket 07)", () => {
    expect(answerWords(INFORMATION, question(INFORMATION), "A")).toBe("Paragraph A");
    expect(answerWords(FEATURES, question(FEATURES), "B")).toBe("B. Ben Osei");
    expect(whyWrongWords(INFORMATION, question(INFORMATION), "A")).toBe(
      "Paragraph A is about who first owned bicycles.",
    );
    expect(whyWrongWords(INFORMATION, question(INFORMATION), "D")).toBeNull();
    expect(whyWrongWords(FEATURES, question(FEATURES), "B")).toBe(
      "Osei wrote about trams, not roads.",
    );
    expect(whyWrongWords(FEATURES, question(FEATURES), "A")).toBeNull();
  });
});

// Tickets 05 to 08 (decision 204): the Question Types brought forward.
describe("the Question Types brought forward", () => {
  const options = ["A", "B", "C", "D", "E"].map((id) => ({ id, text: `Option ${id}` }));
  const CHOOSE: QuestionGroup = {
    type: "multiple_choice",
    choose: 2,
    instruction: "Choose TWO letters, A to E.",
    questions: [{ number: 21, prompt: "Which TWO are true?", options, answers: ["B", "D"] }],
  };
  const STEPS: QuestionGroup = {
    type: "flow_chart_completion",
    instruction: "Complete the flow chart.",
    wordLimit: 2,
    steps: ["Fill in the {9}", "Collect it"],
    questions: [{ number: 9, answers: ["form"] }],
  };
  const MAP: QuestionGroup = {
    type: "map_labelling",
    instruction: "Label the map.",
    image: "map.png",
    options: ["A", "B", "C"].map((id) => ({ id })),
    questions: [{ number: 11, prompt: "Café", answers: ["B"] }],
  };

  it("gives a choose-two question's correct options joined by and (ticket 05)", () => {
    const [group, question] = [CHOOSE, CHOOSE.questions[0]];
    if (question === undefined) throw new Error("no question");
    expect(correctWords(group, question)).toBe("B. Option B and D. Option D");
  });

  it("names a table's and a flow chart's gap by where it is (ticket 07)", () => {
    const [table, steps] = [TABLE.questions[0], STEPS.questions[0]];
    if (table === undefined || steps === undefined) throw new Error("no question");
    expect(promptWords(TABLE, table)).toBe("Ashby · Goods: ……");
    expect(promptWords(STEPS, steps)).toBe("Fill in the ……");
    // Notes of many lines: only the gap's own line, with every gap in it as "……".
    const notes: QuestionGroup = {
      type: "summary_completion",
      instruction: "Complete the notes.",
      wordLimit: 1,
      text: "Library\nOpens at {1}\nBring a {2} and a {3}",
      questions: [
        { number: 1, answers: ["nine"] },
        { number: 2, answers: ["card"] },
        { number: 3, answers: ["pen"] },
      ],
    };
    const [, second] = notes.questions;
    if (second === undefined) throw new Error("no question");
    // Two gaps in one line: the question's own is "……", the other is its number.
    expect(promptWords(notes, second)).toBe("Bring a …… and a (3)");
  });

  it("puts a heading above the gap's line before it, and the question above a lone gap", () => {
    const form: QuestionGroup = {
      type: "summary_completion",
      instruction: "Complete the form.",
      wordLimit: 2,
      text: "Details of complaint:\n{5} missing\nshould be {6} but isn't",
      questions: [
        { number: 5, answers: ["memory card"] },
        { number: 6, answers: ["waterproof"] },
      ],
    };
    expect(form.questions.map((each) => promptWords(form, each))).toEqual([
      "Details of complaint: …… missing",
      "Details of complaint: should be …… but isn't",
    ]);
    // A gap alone on its line: the question above it is shown, also for the second such gap.
    const alone: QuestionGroup = {
      type: "summary_completion",
      instruction: "Complete the information.",
      wordLimit: 1,
      text: "Name TWO characteristics.\n{15}\n{16}",
      questions: [
        { number: 15, answers: ["determination"] },
        { number: 16, answers: ["strength"] },
      ],
    };
    expect(alone.questions.map((each) => promptWords(alone, each))).toEqual([
      "Name TWO characteristics. ……",
      "Name TWO characteristics. ……",
    ]);
  });

  it("gives a map's letter plain (ticket 08)", () => {
    const question = MAP.questions[0];
    if (question === undefined) throw new Error("no question");
    expect(answerWords(MAP, question, "C")).toBe("C");
    expect(correctWords(MAP, question)).toBe("B");
  });
});
