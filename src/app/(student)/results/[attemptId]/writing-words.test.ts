import {
  bandsLockedText,
  markingComesWith,
  preparingText,
  taskStatWords,
  writingBandLine,
} from "./writing-words";

// Ticket 31: the words of a Writing Result with Marking (prototype: Writing Result with Marking).

describe("the line under the estimated Writing band", () => {
  it.each([
    [7, 7, "You reached your target of 7.0."],
    [7.5, 7, "You reached your target of 7.0."],
    [6.5, 7, "Half a band from your target of 7.0. The marks are in Lexical Resource."],
    [6, 7, "One band from your target of 7.0. The marks are in Lexical Resource."],
    [5, 7, "2.0 bands from your target of 7.0. The marks are in Lexical Resource."],
    [5.5, 7, "1.5 bands from your target of 7.0. The marks are in Lexical Resource."],
    [6, null, "Your lowest Criterion here: Lexical Resource."],
  ])("a band of %d against a target of %s", (band, target, line) => {
    expect(writingBandLine(band, target, "Lexical Resource")).toBe(line);
  });
});

describe("the other words", () => {
  it("says how many answers are being marked", () => {
    expect(preparingText(2)).toMatch(
      /^Your two answers are being marked against the four Criteria\./,
    );
    expect(preparingText(1)).toMatch(/^Your answer is being marked/);
  });

  it("names a task's band and its words", () => {
    expect(taskStatWords("Task 1", 87)).toBe("Task 1 band · 87 words");
    expect(taskStatWords("Task 2", 1)).toBe("Task 2 band · 1 word");
  });

  it("names the Tier a locked piece comes with, from the Settings", () => {
    expect(markingComesWith("Plus Pro")).toBe("AI Marking comes with Plus Pro");
    expect(bandsLockedText("Plus")).toBe(
      "Four Criteria for each task, each with its own band, with Plus",
    );
  });
});
