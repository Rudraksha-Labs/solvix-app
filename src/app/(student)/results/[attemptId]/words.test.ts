import { rightWords, submittedWords } from "./words";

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
