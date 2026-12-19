import { render, screen, within } from "@testing-library/react";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { ResultRow, ResultsPage } from "@/modules/results";

import { ResultsView } from "./results-view";
import { resultsView, type Asked, type BoxesRead } from "./view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

// Ticket 34 (stories 137, 139 and 270; decisions 131 and 186; prototype: Results): each Module's
// two boxes, each row opening its own Result with its figure in words, Band Scores labelled an
// estimate, Marking being prepared shown as such, "Show all" and its pop-up, and an invitation
// when there is nothing yet.

const NOW = new Date("2026-12-10T06:00:00Z");

const row = (id: string, overrides: Partial<ResultRow> = {}): ResultRow => ({
  ...{ attemptId: id, title: `Test ${id}`, module: "reading", kind: "express" },
  ...{ submittedAt: NOW, secondsTaken: 240, figure: { kind: "score", right: 3, total: 5 } },
  attempt: null,
  ...overrides,
});

const page = (rows: readonly ResultRow[], more: Partial<ResultsPage> = {}): ResultsPage => ({
  ...{ total: rows.length, page: 1, pages: 1, rows },
  ...more,
});

const EMPTY = page([]);

/** The page with these Results in one Module (Reading unless said), as the server reads it. */
const view = (
  express: ResultsPage,
  moduleMocks: ResultsPage,
  filter: Asked["filter"] = "all",
  show: Asked["show"] = null,
  showAll: ResultsPage | null = null,
) => {
  const shownIn = filter === "all" ? "reading" : filter;
  const boxes: BoxesRead = new Map(
    (["reading", "listening", "writing"] as const).map((name) => [
      name,
      name === shownIn ? { express, module: moduleMocks } : { express: EMPTY, module: EMPTY },
    ]),
  );
  return <ResultsView view={resultsView({ filter, show }, { boxes, showAll, now: NOW })} />;
};

const box = (name: RegExp) => screen.getByRole("region", { name });

describe("the Results page (ticket 34)", () => {
  it("shows Express Mocks and Module Mocks in two boxes, each row opening its own Result", () => {
    render(
      view(
        page([row("a1"), row("a2", { title: "Rooftop gardens" })]),
        page([row("m1", { kind: "module", figure: { kind: "band", band: 6.5 } })]),
      ),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Results" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3 Results");
    const express = within(box(/Express Mocks/));
    expect(express.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/results/a1",
      "/results/a2",
    ]);
    // The box names the Test Kind; each row names its Module, in the Module's colour (owner,
    // 6 December 2026).
    const rooftop = express.getByRole("link", { name: /Rooftop gardens/ });
    expect(rooftop).toHaveTextContent("Reading · Today, 11:45 · 4 min");
    expect(within(rooftop).getByText("Reading")).toHaveAttribute("data-m", "reading");
    expect(express.getAllByText("3 of 5")).toHaveLength(2);
    const modules = within(box(/Module Mocks/));
    expect(modules.getByRole("link", { name: /Test m1/ })).toHaveAttribute("href", "/results/m1");
    expect(modules.getByText("6.5")).toBeInTheDocument();
    expect(modules.getByText("est. band")).toBeInTheDocument();
  });

  it("shows a Marking being prepared, one taking longer and a Model Answer in words", () => {
    render(
      view(
        page([row("w0", { module: "writing", figure: { kind: "model-answer" } })]),
        page([
          row("w1", {
            module: "writing",
            kind: "module",
            figure: { kind: "marking", state: "preparing" },
          }),
          row("w2", {
            module: "writing",
            kind: "module",
            figure: { kind: "marking", state: "delayed" },
          }),
        ]),
      ),
    );
    expect(screen.getByRole("link", { name: /Test w1.*Marking in progress/ })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Test w2.*Taking longer than usual/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Test w0.*Model Answer/ })).toBeInTheDocument();
  });

  it("keeps the filter in the address, and says when a box has none in that Module", () => {
    render(view(page([]), page([row("m1", { kind: "module", module: "writing" })]), "writing"));
    expect(screen.getByRole("link", { name: "Writing" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Reading" })).toHaveAttribute(
      "href",
      "/results?module=reading",
    );
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("href", "/results");
    expect(screen.getByRole("status")).toHaveTextContent("1 Result in Writing");
    expect(within(box(/Express Mocks/)).getByText("No Writing Express Mocks yet.")).toBeVisible();
  });

  it("shows each Module with Results in its own section, under All (decision 186)", () => {
    render(view(page([row("a1")]), EMPTY));
    expect(screen.getByRole("region", { name: "Reading" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Writing" })).toBeNull();
  });

  it("offers Show all, with no number, only when a box has more (decision 186)", () => {
    const five = ["a", "b", "c", "d", "e"].map((id) => row(id));
    render(view(page(five, { total: 12, pages: 3 }), page([row("m1", { kind: "module" })])));
    const link = within(box(/Express Mocks/)).getByRole("link", {
      name: "Show all: Reading Express Mocks",
    });
    expect(link).toHaveTextContent(/^Show all$/);
    expect(link).toHaveAttribute("href", "/results?show=reading-express");
    expect(within(box(/Module Mocks/)).queryByRole("link", { name: /Show all/ })).toBeNull();
  });

  it("opens the Show all pop-up with a page of Results and its pages (decision 186)", () => {
    const shown = page([row("p1", { title: "Night trains" })], { total: 25, page: 2, pages: 3 });
    render(
      view(
        page([row("a1")]),
        EMPTY,
        "reading",
        {
          module: "reading",
          kind: "express",
          query: "night",
          page: 2,
        },
        shown,
      ),
    );
    const dialog = within(screen.getByRole("dialog", { name: "Reading Express Mocks" }));
    expect(dialog.getByRole("link", { name: /Night trains/ })).toHaveAttribute(
      "href",
      "/results/p1",
    );
    expect(dialog.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/results?module=reading&show=reading-express&q=night&page=3",
    );
    expect(dialog.getByRole("searchbox")).toHaveValue("night");
  });

  it("says when no Result matches the search (decision 186)", () => {
    render(
      view(
        page([row("a1")]),
        EMPTY,
        "all",
        {
          module: "reading",
          kind: "express",
          query: "boats",
          page: 1,
        },
        page([]),
      ),
    );
    expect(within(screen.getByRole("dialog")).getByText("No Results match")).toBeInTheDocument();
  });

  it("invites a first test when there are no Results at all", () => {
    render(view(page([]), page([])));
    expect(
      screen.getByRole("heading", { name: "Your first Result is one mock away" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Find a test/ })).toHaveAttribute("href", "/tests");
    expect(screen.queryByRole("region", { name: /Express Mocks/ })).toBeNull();
  });

  it("shows a Test's title as plain text, never as markup", () => {
    const { container } = render(
      view(
        page(HOSTILE_STRINGS.map((title, index) => row(`h${String(index)}`, { title }))),
        page([]),
      ),
    );
    for (const title of HOSTILE_STRINGS) expect(screen.getByText(title)).toBeInTheDocument();
    expect(container.querySelector("script, img, iframe, style")).toBeNull();
  });

  it("says which attempt a Result was for a Test taken more than once (ticket 35)", () => {
    const rows = [
      row("b", { attempt: { number: 2, of: 2 } }),
      row("c"),
      row("a", { attempt: { number: 1, of: 2 } }),
    ];
    render(view(page(rows), page([])));
    const links = within(box(/Express Mocks/)).getAllByRole("link");
    expect(links[0]).toHaveTextContent("attempt 2 of 2");
    expect(links[1]).not.toHaveTextContent(/attempt/);
    expect(links[2]).toHaveTextContent("attempt 1 of 2");
  });
});
