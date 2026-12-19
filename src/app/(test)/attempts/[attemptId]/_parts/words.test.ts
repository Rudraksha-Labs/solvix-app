import { LISTENING_SHEET } from "@tests/support/listening";

import {
  answeredWords,
  checkingWords,
  nextPartWords,
  partEndedWords,
  partStartedWords,
  readyLines,
  groupHeading,
  minutesAndSeconds,
  partName,
  placeWords,
  playingWords,
  sheetNumbers,
  unanswered,
  unansweredWords,
} from "./words";

describe("the running test's words", () => {
  it.each([
    [[1, 2, 3], "multiple_choice", "Questions 1 to 3: Multiple Choice"],
    [[7], "true_false_not_given", "Question 7: True / False / Not Given"],
    [[], "multiple_choice", "Question 0: Multiple Choice"],
  ] as const)("heads %j of %s as %s", (numbers, type, words) => {
    expect(groupHeading(numbers, type)).toBe(words);
  });

  it("finds the questions without an answer, a blank one included", () => {
    expect(unanswered([1, 2, 3, 4], { 1: "A", 3: "  ", 4: "B" })).toEqual([2, 3]);
  });

  it.each([
    [[], 3, "All 3 questions are answered."],
    [[], 1, "All 1 question is answered."],
    [[2], 3, "1 of 3 questions is unanswered: 2."],
    [[2, 5], 40, "2 of 40 questions are unanswered: 2, 5."],
  ])("says %j of %i unanswered as %s", (missing, total, words) => {
    expect(unansweredWords(missing, total)).toBe(words);
  });

  it("counts the answered ones", () => {
    expect(answeredWords(3, 40)).toBe("3 of 40 answered");
  });
});

describe("the Listening screen's words (ticket 25)", () => {
  it.each([
    [0, "0:00"],
    [42.9, "0:42"],
    [348, "5:48"],
    [-3, "0:00"],
  ])("writes %d seconds as %s", (seconds, words) => {
    expect(minutesAndSeconds(seconds)).toBe(words);
  });

  it("says how far through, its part, and the checking time", () => {
    expect(placeWords(42, 348)).toBe("0:42 of 5:48");
    expect(placeWords(42, null)).toBe("0:42");
    expect(partName(1)).toBe("Part 2");
    expect(playingWords(0, 1)).toBe("The recording is playing");
    expect(playingWords(1, 4)).toBe("Playing · Part 2 of 4");
    expect(checkingWords("0:24")).toBe("The test submits itself in 0:24.");
    expect(partEndedWords(0)).toBe("Part 1 has finished");
    expect(nextPartWords(1, 24)).toBe("Part 2 starts in 24 seconds.");
    expect(nextPartWords(1, 1)).toBe("Part 2 starts in 1 second.");
    expect(partStartedWords(1)).toBe("Part 2 has started. Its questions are on the screen.");
  });

  it("says before the start how the test runs, by its parts (decision 215)", () => {
    const fourParts = readyLines(4).join(" ");
    expect(fourParts).toContain("There are 4 parts.");
    expect(fourParts).toContain("After each part you get 30 seconds to check your answers.");
    expect(fourParts).toContain("It keeps playing if you leave the page.");
    expect(fourParts).toContain("The test ends by itself when the time is over.");
    const express = readyLines(1).join(" ");
    expect(express).toContain("After the recording you get 30 seconds to check your answers.");
    expect(express).not.toContain("parts");
  });

  it("numbers every part's questions in order", () => {
    expect(sheetNumbers(LISTENING_SHEET)).toEqual([1, 2]);
  });
});
