import type { ResultRow, ResultsPage } from "@/modules/results";

import { askedOf, resultsView, type Asked, type BoxesRead } from "./view";

// Decision 186: the Results page's boxes and its "Show all" pop-up, from what the server read.

const NOW = new Date("2026-12-10T06:00:00Z");

const row = (id: string): ResultRow => ({
  ...{ attemptId: id, title: `Test ${id}`, module: "reading", kind: "express" },
  ...{ submittedAt: NOW, secondsTaken: 240, figure: { kind: "score", right: 3, total: 5 } },
  attempt: null,
});

const page = (total: number, shown = Math.min(total, 5), more: Partial<ResultsPage> = {}) => ({
  total,
  page: 1,
  pages: Math.max(1, Math.ceil(total / 5)),
  rows: Array.from({ length: shown }, (_, index) => row(`r${String(index)}`)),
  ...more,
});

const NONE = { express: page(0), module: page(0) };

function boxes(change: Partial<Record<"reading" | "listening" | "writing", typeof NONE>>) {
  const read: BoxesRead = new Map([
    ["reading", change.reading ?? NONE],
    ["listening", change.listening ?? NONE],
    ["writing", change.writing ?? NONE],
  ]);
  return read;
}

const ALL: Asked = { filter: "all", show: null };

describe("reading the address", () => {
  it("takes the filter and the pop-up", () => {
    expect(askedOf({})).toEqual(ALL);
    expect(
      askedOf({ module: "writing", show: "writing-module", q: " rivers ", page: "2" }),
    ).toEqual({
      filter: "writing",
      show: { module: "writing", kind: "module", query: "rivers", page: 2 },
    });
    expect(askedOf({ show: "speaking-module" }).show).toBeNull();
  });
});

describe("the boxes (decision 186)", () => {
  it("under All, shows only the Modules with Results, with the total", () => {
    const view = resultsView(ALL, {
      boxes: boxes({ reading: { express: page(7), module: page(1) } }),
      showAll: null,
      now: NOW,
    });
    expect(view.total).toBe(8);
    expect(view.sections.map((section) => section.module)).toEqual(["reading"]);
    const [express, mocks] = view.sections[0]?.boxes ?? [];
    expect(express).toMatchObject({
      kind: "express",
      more: true,
      showHref: "/results?show=reading-express",
    });
    expect(mocks).toMatchObject({ kind: "module", more: false });
  });

  it("under one Module, shows it even with no Results, keeping the filter in its links", () => {
    const view = resultsView(
      { filter: "writing", show: null },
      { boxes: new Map([["writing", NONE]]), showAll: null, now: NOW },
    );
    expect(view.sections.map((section) => section.module)).toEqual(["writing"]);
    expect(view.sections[0]?.boxes[0].showHref).toBe(
      "/results?module=writing&show=writing-express",
    );
    expect(view.total).toBe(0);
  });
});

describe("the Show all pop-up (decision 186)", () => {
  const show = { module: "reading", kind: "express", query: "night", page: 2 } as const;

  it("carries the page read and its addresses, keeping the search", () => {
    const view = resultsView(
      { filter: "reading", show },
      {
        boxes: boxes({ reading: { express: page(25), module: page(0) } }),
        showAll: page(25, 10, { page: 2, pages: 3 }),
        now: NOW,
      },
    );
    expect(view.showAll).toMatchObject({
      module: "reading",
      kind: "express",
      query: "night",
      page: 2,
      closeHref: "/results?module=reading",
      searchHref: "/results?module=reading&show=reading-express",
      previousHref: "/results?module=reading&show=reading-express&q=night",
      nextHref: "/results?module=reading&show=reading-express&q=night&page=3",
    });
    expect(view.showAll?.found.rows).toHaveLength(10);
  });

  it("is closed when nothing was read for it", () => {
    const view = resultsView(
      { filter: "all", show },
      { boxes: boxes({}), showAll: null, now: NOW },
    );
    expect(view.showAll).toBeNull();
  });
});
