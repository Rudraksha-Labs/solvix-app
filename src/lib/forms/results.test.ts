import { parseSearchParams } from "@/lib/entry";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { RESULTS_QUERY_MAX, resultsSearch } from "./results";

// Ticket 34 and decision 186: the Results page's address is checked on the server; anything else
// is refused. The pop-up's own values are made safe by showAllOf (components/show-all).

const parse = (raw: Record<string, string | string[]>) => parseSearchParams(resultsSearch, raw);

describe("the Results page's address", () => {
  it("takes a Module and the Show all pop-up's place", () => {
    expect(parse({})).toEqual({ ok: true, data: {} });
    expect(parse({ module: "writing", show: "writing-module", q: "rivers", page: "2" })).toEqual({
      ok: true,
      data: { module: "writing", show: "writing-module", q: "rivers", page: "2" },
    });
  });

  it.each([
    ["an unknown field", { "express-page": "2" }],
    ["Speaking, which has no Results yet", { module: "speaking" }],
    ["a Module twice", { module: ["reading", "writing"] }],
    ["a search too long", { q: "a".repeat(RESULTS_QUERY_MAX + 1) }],
    ["a page too long", { page: "1".repeat(13) }],
  ])("refuses %s", (_, raw) => {
    expect(parse(raw).ok).toBe(false);
  });

  it("refuses injection-shaped Modules", () => {
    for (const value of HOSTILE_STRINGS) expect(parse({ module: value }).ok).toBe(false);
  });
});
