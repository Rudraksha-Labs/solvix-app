import { countWords, WRITING_CRITERIA, wordsAgainstMinimum } from "./index";

describe("counting a Writing answer's words: runs of letters or digits (spec, Taking a test)", () => {
  it.each([
    ["", 0],
    ["   \n\n  ", 0],
    ["One", 1],
    ["The chart shows three districts.", 5],
    ["  spaces   between\twords\nand lines  ", 5],
    ["In 2010, 35% of homes", 5],
    ["don't", 2],
    ["well-known", 2],
    ["end.Start", 2],
    ["— … !!! ???", 0],
    ["café naïve", 2],
    ["नेपाल राम्रो छ", 3],
    ["3.5 million", 3],
    ["a\n\nb\n\nc", 3],
  ])("%j has %i words", (text, count) => {
    expect(countWords(text)).toBe(count);
  });

  it("counts a long answer quickly and exactly", () => {
    expect(countWords("word ".repeat(4000))).toBe(4000);
  });
});

describe("the word count against the task's minimum (story 111)", () => {
  it("says how many are still to go below the minimum", () => {
    expect(wordsAgainstMinimum(0, 150)).toEqual({ met: false, toGo: 150, share: 0 });
    expect(wordsAgainstMinimum(120, 150)).toEqual({ met: false, toGo: 30, share: 0.8 });
  });

  it("says the minimum is reached at it and beyond, with the meter full", () => {
    expect(wordsAgainstMinimum(150, 150)).toEqual({ met: true, toGo: 0, share: 1 });
    expect(wordsAgainstMinimum(400, 250)).toEqual({ met: true, toGo: 0, share: 1 });
  });
});

describe("the four Criteria each task is marked on (spec, Marking; ticket 28)", () => {
  it("marks Task 1 on Task Achievement and Task 2 on Task Response, with the same other three", () => {
    expect(WRITING_CRITERIA[1]).toEqual([
      "Task Achievement",
      "Coherence and Cohesion",
      "Lexical Resource",
      "Grammatical Range and Accuracy",
    ]);
    expect(WRITING_CRITERIA[2]).toEqual([
      "Task Response",
      "Coherence and Cohesion",
      "Lexical Resource",
      "Grammatical Range and Accuracy",
    ]);
  });
});
