import { matchesQuery, pageOf, showAllHref, showAllOf } from "./address";

/**
 * Decision 186: the "Show all" pop-up lives in the page's address (`show`, `q`, `page`), read on
 * the server, never trusted. Pure, so table-driven.
 */

const MODULES = ["reading", "listening", "writing"] as const;

describe("reading the pop-up from the address", () => {
  it.each([
    [{}, null],
    [{ show: "reading-express" }, { module: "reading", kind: "express", query: "", page: 1 }],
    [
      { show: "writing-module", q: "  Rivers ", page: "3" },
      { module: "writing", kind: "module", query: "Rivers", page: 3 },
    ],
    [{ show: "speaking-express" }, null],
    [{ show: "reading-full" }, null],
    [{ show: ["reading-express"] }, null],
    [{ show: "READING-EXPRESS" }, null],
    [{ show: "<script>" }, null],
    [
      { show: "reading-express", page: "0" },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
    [
      { show: "reading-express", page: "-2" },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
    [
      { show: "reading-express", page: "2.5" },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
    [
      { show: "reading-express", page: "x" },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
    [
      { show: "reading-express", page: "99999999999" },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
    [
      { show: "reading-express", q: ["a", "b"] },
      { module: "reading", kind: "express", query: "", page: 1 },
    ],
  ])("%j reads as %j", (raw, shown) => {
    expect(showAllOf(MODULES, raw)).toEqual(shown);
  });

  it("keeps at most 100 characters of the search", () => {
    const shown = showAllOf(MODULES, { show: "reading-express", q: "a".repeat(500) });
    expect(shown?.query).toHaveLength(100);
  });
});

describe("the pop-up's addresses", () => {
  it.each([
    ["/tests", {}, "/tests?show=reading-express"],
    ["/tests?module=reading", {}, "/tests?module=reading&show=reading-express"],
    ["/tests", { query: "night trains" }, "/tests?show=reading-express&q=night+trains"],
    ["/tests", { query: "a&b=c" }, "/tests?show=reading-express&q=a%26b%3Dc"],
    ["/tests", { page: 2 }, "/tests?show=reading-express&page=2"],
    ["/tests", { query: "x", page: 1 }, "/tests?show=reading-express&q=x"],
  ])("from %s with %j", (base, change, href) => {
    expect(showAllHref(base, { module: "reading", kind: "express" }, change)).toBe(href);
  });
});

describe("searching titles", () => {
  it.each([
    ["Night trains return", "", true],
    ["Night trains return", "trains", true],
    ["Night trains return", "TRAINS", true],
    ["Night trains return", "night  trains", true],
    ["Night trains return", "boats", false],
    ["Café culture", "café", true],
    ["100% recycled", "%", true],
    ["a_b", "_", true],
    ["plain", ".*", false],
  ])("%s matches %j: %s", (title, query, matches) => {
    expect(matchesQuery(title, query)).toBe(matches);
  });
});

describe("a page of a list", () => {
  const items = Array.from({ length: 25 }, (_, index) => index + 1);
  it.each([
    [1, [1, 12], 3],
    [2, [13, 24], 3],
    [3, [25, 25], 3],
    [9, [25, 25], 3],
  ])("page %i shows %j of %i pages", (page, [first, last], pages) => {
    const shown = pageOf(items, page, 12);
    expect([shown.items[0], shown.items.at(-1)]).toEqual([first, last]);
    expect(shown.pages).toBe(pages);
    expect(shown.page).toBe(Math.min(page, pages));
  });

  it("has one empty page when nothing is in it", () => {
    expect(pageOf([], 1, 12)).toEqual({ items: [], page: 1, pages: 1, total: 0 });
  });
});
