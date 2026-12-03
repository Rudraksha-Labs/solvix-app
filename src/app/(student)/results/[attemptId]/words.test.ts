import { reasonWords, rightWords, submittedWords } from "./words";

describe("the plain page after submitting", () => {
  it("counts the right answers", () => {
    expect(rightWords(7, 10)).toBe("7 of 10 right");
    expect(rightWords(0, 1)).toBe("0 of 1 right");
  });

  it("says when the clock submitted the answers", () => {
    expect(submittedWords("clock")).toMatch(/time ran out/);
    expect(submittedWords("student")).toMatch(/submitted/);
  });
});

// Ticket 21 (story 126): the word limit's reason, in words, on every Tier and kind.
describe("why a gap answer is wrong", () => {
  it.each([
    [1, "Too many words: the answer allows one word."],
    [2, "Too many words: the answer allows two words."],
    [3, "Too many words: the answer allows three words."],
    [5, "Too many words: the answer allows five words."],
  ])("says the limit of %i", (limit, words) => {
    expect(reasonWords({ kind: "word_limit", limit })).toBe(words);
  });
});
