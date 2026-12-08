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
    [SUMMARY, "Gap 3 in the summary", "tram or (the) trams"],
    [YES_NO, "Cycling is safe.", "No"],
    [TABLE, "Gap 7 in the notes", "wool"],
    [WORD_LIST, "Gap 8 in the summary", "A. wool"],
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
