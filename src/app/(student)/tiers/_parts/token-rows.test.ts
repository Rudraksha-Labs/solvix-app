import { tokenRows } from "./token-rows";

// The Premium Period's day tokens (story 150) split into rows of near equal length, so the
// last row is never a lone token: 31 days are 11, 10 and 10, not 15, 15 and 1.

describe("the day tokens' rows", () => {
  it.each([
    [7, [7]],
    [12, [12]],
    [13, [7, 6]],
    [30, [10, 10, 10]],
    [31, [11, 10, 10]],
    [62, [11, 11, 10, 10, 10, 10]],
  ])("%i days make rows of %o", (total, lengths) => {
    const rows = tokenRows(total);
    expect(rows.map((row) => row.length)).toEqual(lengths);
    expect(rows.flat()).toEqual(Array.from({ length: total }, (_, day) => day));
  });

  it("makes no row for no days", () => {
    expect(tokenRows(0)).toEqual([]);
  });
});
