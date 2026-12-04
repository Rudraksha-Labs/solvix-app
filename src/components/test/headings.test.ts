import { headingChanges, headingUse, movedFrom } from "./headings";

// Ticket 22 (story 94): which paragraphs a heading went to, and what choosing a heading changes.
// A heading goes to one paragraph: chosen for another, it moves there.

const QUESTIONS = [
  { number: 1, paragraph: "A" },
  { number: 2, paragraph: "B" },
  { number: 3, paragraph: null },
];

describe("headingUse", () => {
  it("names the paragraph each heading went to, and nothing for one not used", () => {
    const use = headingUse(QUESTIONS, { 1: "iii", 2: "i" });
    expect(use.get("iii")).toEqual([{ number: 1, place: "paragraph A" }]);
    expect(use.get("i")).toEqual([{ number: 2, place: "paragraph B" }]);
    expect(use.get("ii")).toBeUndefined();
  });

  it("says the question where there is no paragraph letter", () => {
    expect(headingUse(QUESTIONS, { 3: "ii" }).get("ii")).toEqual([
      { number: 3, place: "question 3" },
    ]);
  });

  it("counts an empty answer as no heading", () => {
    expect(headingUse(QUESTIONS, { 1: "" }).size).toBe(0);
  });

  it("lists every paragraph where one heading was given twice", () => {
    expect(headingUse(QUESTIONS, { 1: "i", 2: "i" }).get("i")).toHaveLength(2);
  });
});

describe("headingChanges", () => {
  it("sets the heading of a paragraph", () => {
    expect(headingChanges(1, "iii", QUESTIONS, {})).toEqual([{ number: 1, value: "iii" }]);
  });

  it("clears a paragraph's heading without touching the others", () => {
    expect(headingChanges(1, "", QUESTIONS, { 1: "iii", 2: "" })).toEqual([
      { number: 1, value: "" },
    ]);
  });

  it("moves a heading used for another paragraph", () => {
    expect(headingChanges(2, "iii", QUESTIONS, { 1: "iii", 3: "i" })).toEqual([
      { number: 1, value: "" },
      { number: 2, value: "iii" },
    ]);
  });

  it("changes nothing else when a paragraph keeps its own heading", () => {
    expect(headingChanges(1, "iii", QUESTIONS, { 1: "iii" })).toEqual([
      { number: 1, value: "iii" },
    ]);
  });
});

describe("movedFrom", () => {
  it("names where a moved heading came from", () => {
    expect(movedFrom(2, "iii", QUESTIONS, { 1: "iii" })).toBe("paragraph A");
  });

  it("is null when nothing moved", () => {
    expect(movedFrom(2, "iii", QUESTIONS, {})).toBeNull();
    expect(movedFrom(2, "", QUESTIONS, { 1: "" })).toBeNull();
  });
});
