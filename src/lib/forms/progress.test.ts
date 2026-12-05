import { parseSearchParams } from "@/lib/entry";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { filtered, filterOf, NO_FILTER, progressHref, progressSearch } from "./progress";

// Ticket 36 (story 145): the Progress page's filters are its address, checked on the server.

const parse = (raw: Record<string, string | string[]>) => parseSearchParams(progressSearch, raw);

describe("the Progress page's address", () => {
  it("takes a Module, a kind and a period", () => {
    expect(parse({})).toEqual({ ok: true, data: {} });
    expect(parse({ module: "writing", kind: "module", period: "30" })).toEqual({
      ok: true,
      data: { module: "writing", kind: "module", period: "30" },
    });
  });

  it.each([
    ["an unknown field", { show: "all" }],
    ["Speaking, which has no Results yet", { module: "speaking" }],
    ["a kind that does not exist", { kind: "full" }],
    ["a period not offered", { period: "90" }],
    ["a Module twice", { module: ["reading", "writing"] }],
    ["a period as a number with spaces", { period: " 7" }],
  ])("refuses %s", (_, raw) => {
    expect(parse(raw).ok).toBe(false);
  });

  it.each(HOSTILE_STRINGS)("refuses an injection-shaped value: %s", (value) => {
    expect(parse({ module: value }).ok).toBe(false);
    expect(parse({ period: value }).ok).toBe(false);
  });
});

describe("the filters and their address", () => {
  it.each([
    [{}, NO_FILTER, "/progress"],
    [
      { module: "reading" as const },
      { ...NO_FILTER, module: "reading" },
      "/progress?module=reading",
    ],
    [
      { module: "writing" as const, kind: "module" as const, period: "7" as const },
      { module: "writing", kind: "module", period: "7" },
      "/progress?module=writing&kind=module&period=7",
    ],
    [{ period: "30" as const }, { ...NO_FILTER, period: "30" }, "/progress?period=30"],
  ])("reads %j and writes it back", (search, filter, href) => {
    expect(filterOf(search)).toEqual(filter);
    expect(progressHref(filterOf(search))).toBe(href);
  });

  it("says whether anything is set", () => {
    expect(filtered(NO_FILTER)).toBe(false);
    expect(filtered({ ...NO_FILTER, kind: "express" })).toBe(true);
  });
});
