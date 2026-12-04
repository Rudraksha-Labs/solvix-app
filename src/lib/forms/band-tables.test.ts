import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { BAND_STEPS, bandTablesSetting, bandText, rangeWords, type BandTable } from "./band-tables";
import { bandTablesForm, settingProblems } from "./settings";

// Ticket 23 (story 243): the band tables, correct answers out of 40 to an estimated Band Score,
// one for Reading and one for Listening. Bands rise with the score, in half steps.

const TABLE: BandTable = [
  { from: 39, band: 9 },
  { from: 30, band: 7 },
  { from: 15, band: 5 },
  { from: 4, band: 2.5 },
];

const both = (reading: unknown, listening: unknown = TABLE) => ({ reading, listening });

describe("a band table", () => {
  it("takes rows whose correct answers and bands both rise", () => {
    expect(bandTablesSetting.parse(both(TABLE))).toEqual({ reading: TABLE, listening: TABLE });
  });

  it("refuses a row needing no more correct answers than the row below it", () => {
    const table = [TABLE[0], { from: 15, band: 7 }, TABLE[2], TABLE[3]];
    expect(settingProblems(bandTablesSetting, both(table))).toEqual({
      "reading.1.from": "Each row needs more correct answers than the row below it.",
    });
  });

  it("refuses a band that does not rise with the score", () => {
    const table = [TABLE[0], { from: 30, band: 5 }, TABLE[2], TABLE[3]];
    expect(settingProblems(bandTablesSetting, both(TABLE, table))).toEqual({
      "listening.1.band":
        "Bands rise with the score: give this row a higher band than the row below it.",
    });
  });

  it.each([6.3, 9.5, 0.5, 0, -1, "7.0", null])("refuses the band %s", (band) => {
    const table = [{ from: 39, band }];
    expect(settingProblems(bandTablesSetting, both(table))).toEqual({
      "reading.0.band": "Choose a Band Score from 1.0 to 9.0, in half steps.",
    });
  });

  it.each([0, 41, 2.5, Number.NaN, "30", null])("refuses %s correct answers", (from) => {
    const table = [{ from, band: 9 }];
    expect(settingProblems(bandTablesSetting, both(table))).toEqual({
      "reading.0.from": "Give the correct answers as a whole number from 1 to 40.",
    });
  });

  it("refuses an empty table, unknown fields and a missing Module", () => {
    expect(settingProblems(bandTablesSetting, both([]))).toEqual({
      reading: "A band table needs at least one row.",
    });
    expect(Object.keys(settingProblems(bandTablesSetting, both([{ ...TABLE[0], x: 1 }])))).toEqual([
      "reading.0",
    ]);
    expect(bandTablesSetting.safeParse({ reading: TABLE }).success).toBe(false);
    expect(bandTablesSetting.safeParse({ ...both(TABLE), speaking: TABLE }).success).toBe(false);
  });

  it("refuses more rows than there are half steps", () => {
    const table = Array.from({ length: BAND_STEPS.length + 1 }, (_, index) => ({
      from: 40 - index,
      band: 9,
    }));
    expect(settingProblems(bandTablesSetting, both(table))).toHaveProperty("reading");
  });
});

describe("the band tables form", () => {
  it("takes the whole value as JSON text in one field", () => {
    const form = new FormData();
    form.set("value", JSON.stringify(both(TABLE)));
    expect(bandTablesForm.checkFormData(form)).toEqual({
      ok: true,
      data: { value: { reading: TABLE, listening: TABLE } },
    });
  });

  it.each(HOSTILE_STRINGS)("refuses hostile text %#", (text) => {
    const form = new FormData();
    form.set("value", text);
    expect(bandTablesForm.checkFormData(form).ok).toBe(false);
  });
});

describe("a band table in words", () => {
  it("says a band with one decimal", () => {
    expect([9, 7, 2.5].map(bandText)).toEqual(["9.0", "7.0", "2.5"]);
  });

  it("says the range of correct answers each row covers, up to 40", () => {
    expect(TABLE.map((_, index) => rangeWords(TABLE, index))).toEqual([
      "39 to 40",
      "30 to 38",
      "15 to 29",
      "4 to 14",
    ]);
    expect(rangeWords([{ from: 40, band: 9 }], 0)).toBe("40");
    expect(rangeWords(TABLE, 9)).toBe("");
  });

  it("offers every half step from 9.0 down to 1.0", () => {
    expect(BAND_STEPS[0]).toBe(9);
    expect(BAND_STEPS.at(-1)).toBe(1);
    expect(BAND_STEPS).toHaveLength(17);
  });
});
