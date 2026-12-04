import type { BandTable } from "@/lib/forms/band-tables";

import { bandFor } from "./index";

// Ticket 23 (story 121; spec, Marking Reading and Listening): correct answers out of 40 looked up
// in the Module's band table. A pure function, table-driven.

const TABLE: BandTable = [
  { from: 39, band: 9 },
  { from: 37, band: 8.5 },
  { from: 30, band: 7 },
  { from: 23, band: 6 },
  { from: 4, band: 2.5 },
];

describe("a Band Score from correct answers", () => {
  it.each([
    [40, 9],
    [39, 9],
    [38, 8.5],
    [37, 8.5],
    [36, 7],
    [30, 7],
    [29, 6],
    [23, 6],
    [22, 2.5],
    [4, 2.5],
  ])("%i correct is band %d", (correct, band) => {
    expect(bandFor(correct, TABLE)).toBe(band);
  });

  it.each([3, 1, 0])("%i correct, below every row, is band 0", (correct) => {
    expect(bandFor(correct, TABLE)).toBe(0);
  });
});
