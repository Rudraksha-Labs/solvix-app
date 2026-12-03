import { addHighlight, highlightsSchema, removeHighlight, segmentsOf } from "./highlights";

// Ticket 20 (story 88): highlighting passage text and removing a highlight. A highlight is a
// stretch of one paragraph, kept as where it starts and ends in that paragraph's text.

const at = (paragraph: number, from: number, to: number) => ({ passage: 0, paragraph, from, to });

describe("adding a highlight", () => {
  it("keeps a new stretch", () => {
    expect(addHighlight([], at(0, 2, 6))).toEqual([at(0, 2, 6)]);
  });

  it("joins stretches that overlap or touch in the same paragraph", () => {
    expect(addHighlight([at(0, 2, 6)], at(0, 4, 9))).toEqual([at(0, 2, 9)]);
    expect(addHighlight([at(0, 2, 6)], at(0, 6, 8))).toEqual([at(0, 2, 8)]);
    expect(addHighlight([at(0, 2, 4), at(0, 8, 10)], at(0, 3, 9))).toEqual([at(0, 2, 10)]);
  });

  it("keeps stretches of other paragraphs and passages apart", () => {
    const other = { passage: 1, paragraph: 0, from: 2, to: 6 };
    expect(addHighlight([at(1, 2, 6), other], at(0, 4, 9))).toEqual([
      at(1, 2, 6),
      other,
      at(0, 4, 9),
    ]);
  });

  it("ignores an empty or backwards stretch", () => {
    expect(addHighlight([at(0, 2, 6)], at(0, 5, 5))).toEqual([at(0, 2, 6)]);
    expect(addHighlight([], at(0, 7, 3))).toEqual([]);
  });
});

describe("removing a highlight", () => {
  it("takes away only the one pressed", () => {
    expect(removeHighlight([at(0, 2, 6), at(1, 0, 3)], at(0, 2, 6))).toEqual([at(1, 0, 3)]);
  });
});

describe("a paragraph's text in pieces", () => {
  it("is one plain piece with no highlight", () => {
    expect(segmentsOf("Night markets", [])).toEqual([{ text: "Night markets", mark: null }]);
  });

  it("marks the highlighted stretches, in order, within the text", () => {
    expect(segmentsOf("Night markets open late", [at(0, 14, 18), at(0, 0, 5)])).toEqual([
      { text: "Night", mark: at(0, 0, 5) },
      { text: " markets ", mark: null },
      { text: "open", mark: at(0, 14, 18) },
      { text: " late", mark: null },
    ]);
  });

  it("clips a stretch running past the end", () => {
    expect(segmentsOf("Night", [at(0, 3, 40)])).toEqual([
      { text: "Nig", mark: null },
      { text: "ht", mark: at(0, 3, 40) },
    ]);
  });
});

describe("highlights kept in the browser", () => {
  it("accepts a list of stretches", () => {
    expect(highlightsSchema.safeParse([at(0, 1, 2)]).success).toBe(true);
  });

  it.each([
    ["not a list", { passage: 0 }],
    ["an unknown field", [{ ...at(0, 1, 2), html: "<b>" }]],
    ["text for a number", [{ ...at(0, 1, 2), from: "1" }]],
    ["a negative place", [at(0, -1, 2)]],
  ])("refuses %s", (_case, value) => {
    expect(highlightsSchema.safeParse(value).success).toBe(false);
  });
});
