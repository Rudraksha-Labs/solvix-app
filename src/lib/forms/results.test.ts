import { parseSearchParams } from "@/lib/entry";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { RESULTS_PAGE_MAX, resultsSearch } from "./results";

// Ticket 34: the Results page's address is checked on the server; anything else is refused.

const parse = (raw: Record<string, string | string[]>) => parseSearchParams(resultsSearch, raw);

describe("the Results page's address", () => {
  it("takes a Module and each box's page", () => {
    expect(parse({})).toEqual({ ok: true, data: {} });
    expect(parse({ module: "writing", "express-page": "2", "module-page": "3" })).toEqual({
      ok: true,
      data: { module: "writing", "express-page": 2, "module-page": 3 },
    });
  });

  it.each([
    ["an unknown field", { show: "all" }],
    ["Speaking, which has no Results yet", { module: "speaking" }],
    ["a Module twice", { module: ["reading", "writing"] }],
    ["a page of nought", { "express-page": "0" }],
    ["a page that is not whole", { "module-page": "1.5" }],
    ["a page that is not a number", { "module-page": "two" }],
    ["a page past the furthest", { "express-page": String(RESULTS_PAGE_MAX + 1) }],
  ])("refuses %s", (_, raw) => {
    expect(parse(raw).ok).toBe(false);
  });

  it("refuses injection-shaped values", () => {
    for (const value of HOSTILE_STRINGS) {
      expect(parse({ module: value }).ok).toBe(false);
      expect(parse({ "express-page": value }).ok).toBe(false);
    }
  });
});
