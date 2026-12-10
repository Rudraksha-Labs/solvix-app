import { render, screen, within } from "@testing-library/react";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { KindOffer } from "@/modules/entitlements";
import type { ListedTest } from "@/modules/question-bank";
import type { Taken } from "@/modules/results";

import { TestsView } from "./tests-view";
import { testsPlan, testsView, type CardInput, type PlanInput } from "./view";

// Ticket 24 (stories 56, 60 to 69; prototype: Tests, under All and under one Module): the
// filters, the two views and the badges, from what the server decided.

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const test = (
  id: string,
  module: ListedTest["module"],
  kind: ListedTest["kind"],
  title = `Test ${id}`,
): ListedTest => ({
  id,
  title,
  module,
  kind,
  minutes: kind === "express" ? 5 : 60,
  size: kind === "express" ? "5 questions" : "40 questions",
});

const TESTS = [
  test("r1", "reading", "express", "Rooftop gardens"),
  test("r2", "reading", "express", "Market towns"),
  test("r3", "reading", "module", "Academic Reading 1"),
  test("l1", "listening", "express", "Joining the library"),
];

const OPEN: KindOffer = { state: "open", left: 3 };
const twice: Taken = {
  times: 2,
  last: { right: 3, total: 5, band: null },
  best: { right: 5, total: 5, band: null },
};

type ViewInput = PlanInput & CardInput;

function draw(change: Partial<ViewInput> = {}, running: React.ReactNode = null): void {
  const tests = change.details === undefined ? TESTS : [...change.details.values()];
  const input: ViewInput = {
    filter: "all",
    show: null,
    index: tests.map(({ id, title, module, kind }) => ({ id, title, module, kind })),
    details: new Map(tests.map((item) => [item.id, item])),
    taken: new Map(),
    opened: new Set(),
    offers: { express: OPEN, module: OPEN },
    takeable: (module: ListedTest["module"]) => module === "reading",
    ...change,
  };
  render(<TestsView view={testsView(testsPlan(input), input)} running={running} />);
}

const only = (...tests: ListedTest[]): Partial<ViewInput> => ({
  details: new Map(tests.map((item) => [item.id, item])),
});

/** Five Reading Express Mocks, "Night trains 1" to "Night trains 5". */
const FIVE = Array.from({ length: 5 }, (_, index) =>
  test(`n${String(index + 1)}`, "reading", "express", `Night trains ${String(index + 1)}`),
);

describe("the head and the Module filters (story 60)", () => {
  it("has the title, the one-line introduction and the filters as links, All chosen", () => {
    draw();
    expect(screen.getByRole("heading", { level: 1, name: "Tests" })).toBeInTheDocument();
    expect(screen.getByText(/Express Mocks take minutes/)).toBeInTheDocument();
    const filters = within(screen.getByRole("navigation", { name: "Show Tests for" }));
    const links = filters.getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["All", "/tests"],
      ["Reading", "/tests?module=reading"],
      ["Listening", "/tests?module=listening"],
      ["Writing", "/tests?module=writing"],
    ]);
    expect(filters.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
    expect(filters.getByRole("link", { name: "Reading" })).not.toHaveAttribute("aria-current");
  });

  it("marks the chosen Module", () => {
    draw({ filter: "listening" });
    const filters = within(screen.getByRole("navigation", { name: "Show Tests for" }));
    expect(filters.getByRole("link", { name: "Listening" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows the link back to a test left running", () => {
    draw({}, <p>Continue the test</p>);
    expect(screen.getByText("Continue the test")).toBeInTheDocument();
  });
});

describe("under All (stories 61 and 68; decision 186)", () => {
  it("shows each Module with two boxes of its first Tests, then what is coming", () => {
    draw({ taken: new Map([["r1", twice]]) });
    const reading = within(screen.getByRole("region", { name: "Reading" }));
    expect(reading.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Express Mocks 2",
      "Market towns",
      "Rooftop gardens",
      "Module Mocks 1",
      "Academic Reading 1",
    ]);
    expect(reading.queryByRole("link", { name: /Show all/ })).toBeNull();
    expect(
      within(screen.getByRole("region", { name: "Writing" })).getAllByText(/here yet/),
    ).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Speaking" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Full Mock" })).toBeInTheDocument();
    expect(screen.getAllByText("Coming soon").length).toBeGreaterThanOrEqual(2);
  });

  it("offers Show all, with no number, when a box has more than it shows", () => {
    draw(only(...FIVE));
    const reading = within(screen.getByRole("region", { name: "Reading" }));
    const box = within(reading.getByRole("region", { name: /Express Mocks/ }));
    const link = box.getByRole("link", { name: "Show all: Reading Express Mocks" });
    expect(link).toHaveTextContent(/^Show all$/);
    expect(link).toHaveAttribute("href", "/tests?show=reading-express");
    expect(link).toHaveAttribute("id", "show-reading-express");
  });

  it("shows a Module whose screen comes later as Coming soon, not a link", () => {
    draw();
    const listening = within(screen.getByRole("region", { name: "Listening" }));
    expect(listening.getByText("Joining the library").closest("a")).toBeNull();
    expect(listening.getByText("Coming soon")).toBeInTheDocument();
  });
});

describe("under one Module (decision 186)", () => {
  it("shows that Module's two boxes of up to four, not taken first, and nothing coming", () => {
    draw({ filter: "reading", taken: new Map([["r1", twice]]) });
    expect(screen.queryByRole("heading", { name: "Full Mock" })).toBeNull();
    const express = within(screen.getByRole("region", { name: /Express Mocks/ }));
    expect(express.getAllByText(/Rooftop gardens|Market towns/).map((n) => n.textContent)).toEqual([
      "Market towns",
      "Rooftop gardens",
    ]);
    expect(screen.getByRole("region", { name: /Module Mocks/ })).toBeInTheDocument();
    expect(screen.getByText("Market towns").closest("a")).toHaveAttribute(
      "href",
      "/tests/r2?from=reading",
    );
  });

  it("says so in one line when every Test in a box has been taken", () => {
    draw({
      filter: "reading",
      taken: new Map([
        ["r1", twice],
        ["r2", twice],
      ]),
    });
    expect(
      screen.getByText("You have taken every Express Mock here. Take one again below."),
    ).toBeInTheDocument();
  });
});

describe("the Show all pop-up (decision 186)", () => {
  it("opens from the address with the Module's Tests of that kind", () => {
    draw({
      ...only(...FIVE),
      filter: "reading",
      show: { module: "reading", kind: "express", query: "", page: 1 },
    });
    const dialog = within(screen.getByRole("dialog", { name: "Reading Express Mocks" }));
    const titles = FIVE.map((item) => item.title);
    expect(
      dialog.getAllByRole("link").map((link) => /Night trains \d/.exec(link.textContent)?.[0]),
    ).toEqual(titles);
    expect(dialog.getByRole("searchbox", { name: "Search by title" })).toBeInTheDocument();
  });

  it("says when no Test matches the search", () => {
    draw({
      ...only(...FIVE),
      show: { module: "reading", kind: "express", query: "boats", page: 1 },
    });
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("No Tests match")).toBeInTheDocument();
    expect(dialog.getByRole("searchbox")).toHaveValue("boats");
  });
});

describe("each card and its badge (stories 63, 64, 56 and 67)", () => {
  it("shows the length and size, and New with a mark", () => {
    draw({ filter: "reading" });
    const card = within(screen.getByRole("link", { name: /Market towns/ }));
    expect(card.getByText("5 min")).toBeInTheDocument();
    expect(card.getByText("5 questions")).toBeInTheDocument();
    const tag = card.getByText("New");
    expect(tag.querySelector("svg")).not.toBeNull();
  });

  it("has no Express Mock or Module Mock badge: the box it sits in already says (owner, 8 December 2026)", () => {
    draw({ filter: "reading" });
    for (const card of screen.getAllByRole("link", { name: /Market towns|Rooftop gardens/ })) {
      expect(within(card).queryByText(/^(Express|Module) Mock$/)).toBeNull();
    }
  });

  it("shows no badge on a Test opened but never taken (decision 184)", () => {
    draw({ filter: "reading", opened: new Set(["r2"]) });
    const card = within(screen.getByRole("link", { name: /Market towns/ }));
    expect(card.queryByText("New")).toBeNull();
    expect(card.queryByText(/Taken/)).toBeNull();
    expect(
      within(screen.getByRole("link", { name: /Rooftop gardens/ })).getByText("New"),
    ).toBeInTheDocument();
  });

  it("shows Taken, not New, on a Test opened and taken (decision 184)", () => {
    draw({ filter: "reading", opened: new Set(["r1"]), taken: new Map([["r1", twice]]) });
    const card = within(screen.getByRole("link", { name: /Rooftop gardens/ }));
    expect(card.getByText("Taken 2 times")).toBeInTheDocument();
    expect(card.queryByText("New")).toBeNull();
  });

  it("shows Taken with the count, the last score and the best", () => {
    draw({ filter: "reading", taken: new Map([["r1", twice]]) });
    const card = within(screen.getByRole("link", { name: /Rooftop gardens/ }));
    expect(card.getByText("Taken 2 times").querySelector("svg")).not.toBeNull();
    expect(card.getByText("3 of 5")).toBeInTheDocument();
    expect(card.getByText("5 of 5")).toBeInTheDocument();
    expect(card.getByText("Take again to improve")).toBeInTheDocument();
  });

  it("shows a Band Score as an estimate, and Taken alone where the Result has no score", () => {
    const band: Taken = { times: 1, last: { right: 30, total: 40, band: 7 }, best: null };
    const none: Taken = { times: 1, last: null, best: null };
    draw({
      filter: "reading",
      taken: new Map([
        ["r3", band],
        ["r2", none],
      ]),
    });
    expect(screen.getByText("est. band 7.0")).toBeInTheDocument();
    const writingLike = within(screen.getByRole("link", { name: /Market towns/ }));
    expect(writingLike.getByText("Taken")).toBeInTheDocument();
    expect(writingLike.queryByText(/Last score/)).toBeNull();
  });

  it("says when none are left this month", () => {
    draw({
      filter: "reading",
      offers: { express: { state: "none-left", offerPremium: true }, module: OPEN },
    });
    expect(
      within(screen.getByRole("link", { name: /Market towns/ })).getByText("None left this month"),
    ).toBeInTheDocument();
  });

  it("wraps a locked Module Mock with the Tier it comes with and what it gives, linking to the Tiers", () => {
    const locked: KindOffer = {
      state: "locked",
      comesWith: "Silver",
      gives: ["20 Module Mocks this month, at the real exam length", "An estimated Band Score"],
    };
    draw({ filter: "reading", offers: { express: OPEN, module: locked } });
    const card = screen.getByRole("link", { name: /Academic Reading 1, Module Mock, locked/ });
    expect(card).toHaveAttribute("href", "/tiers");
    expect(card).toHaveAccessibleName(/comes with Silver/);
    expect(within(card).getByText("With Silver")).toBeInTheDocument();
    expect(card).toHaveTextContent(/real exam length/);
    expect(within(card).queryByText("New")).toBeNull();
  });

  it("shows a hostile title as plain text", () => {
    const [hostile = "<b>x</b>"] = HOSTILE_STRINGS;
    draw({ filter: "reading", ...only(test("x", "reading", "express", hostile)) });
    expect(screen.getByText(hostile)).toBeInTheDocument();
  });
});
