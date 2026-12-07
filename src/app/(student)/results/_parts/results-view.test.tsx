import { render, screen, within } from "@testing-library/react";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { ResultRow, ResultsPage } from "@/modules/results";

import { ResultsView } from "./results-view";
import type { ResultsView as View } from "./view";

// Ticket 34 (stories 137, 139 and 270; decision 131; prototype: Results): two boxes, each row
// opening its own Result with its figure in words, Band Scores labelled an estimate, Marking
// being prepared shown as such, pages, and an invitation when there is nothing yet.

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

const view = (express: ResultsPage, moduleMocks: ResultsPage, filter: View["filter"] = "all") => (
  <ResultsView view={{ filter, boxes: { express, module: moduleMocks }, now: NOW }} />
);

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
    render(view(page([]), page([row("m1", { kind: "module" })]), "writing"));
    expect(screen.getByRole("link", { name: "Writing" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Reading" })).toHaveAttribute(
      "href",
      "/results?module=reading",
    );
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("href", "/results");
    expect(screen.getByRole("status")).toHaveTextContent("1 Result in Writing");
    expect(
      within(box(/Express Mocks/)).getByText("No Express Mocks in Writing yet."),
    ).toBeVisible();
  });

  it("pages each box on its own, keeping the filter and the other box's page", () => {
    const rows = [row("a1")];
    render(
      view(
        page(rows, { total: 25, page: 2, pages: 3 }),
        page([row("m1", { kind: "module" })], { total: 12, page: 2, pages: 2 }),
        "reading",
      ),
    );
    const express = within(screen.getByRole("navigation", { name: "Express Mocks, pages" }));
    expect(express.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(express.getByRole("link", { name: "Newer" })).toHaveAttribute(
      "href",
      "/results?module=reading&module-page=2",
    );
    expect(express.getByRole("link", { name: "Older" })).toHaveAttribute(
      "href",
      "/results?module=reading&express-page=3&module-page=2",
    );
    const modules = within(screen.getByRole("navigation", { name: "Module Mocks, pages" }));
    expect(modules.queryByRole("link", { name: "Older" })).toBeNull();
    expect(modules.getByRole("link", { name: "Newer" })).toHaveAttribute(
      "href",
      "/results?module=reading&express-page=2",
    );
  });

  it("shows no pages when a box fits on one", () => {
    render(view(page([row("a1")]), page([])));
    expect(screen.queryByRole("navigation", { name: /pages/ })).toBeNull();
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
