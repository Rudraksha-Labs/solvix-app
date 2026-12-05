import { render, screen } from "@testing-library/react";

import type { StartFacts } from "@/modules/attempts";
import type { TestHistory } from "@/modules/results";

import { StartAction } from "./start-action";

// Ticket 24 (story 56): with none left this month, the start page replaces Start with when more
// can be taken and, on Basic or a Trial, how to get Premium; its way back keeps the Tests page's
// Module filter.

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const FACTS: StartFacts = {
  testId: "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c",
  title: "Night markets",
  module: "reading",
  kind: "express",
  minutes: 5,
  passages: 1,
  questions: 3,
  passageTitle: "After dark",
  tasks: [],
  parts: [{ type: "multiple_choice", questions: 3 }],
  decision: { ok: false, reason: "none-left", restartsAt: new Date(), offerPremium: true },
  inProgress: null,
};

function show(facts: StartFacts, back?: string, taken: TestHistory | null = null): void {
  render(
    <StartAction
      facts={facts}
      confirmed
      restartsOn="1 January"
      start={vi.fn()}
      taken={taken}
      {...(back === undefined ? {} : { back })}
    />,
  );
}

const OPEN: StartFacts = { ...FACTS, decision: { ok: true, left: 4, copy: copyOf() } };

function copyOf(): Extract<StartFacts["decision"], { ok: true }>["copy"] {
  return {
    ...{ kind: "express", tierRank: 0, trial: false },
    result: { bandScore: false, explanations: false, writingMarking: "none" },
  };
}

describe("a Test taken before (ticket 35; story 70)", () => {
  it("says how many times and the last score, and its button reads Take it again", () => {
    show(OPEN, undefined, { times: 2, last: { kind: "score", right: 3, total: 5 } });
    expect(screen.getByText(/You have taken this 2 times\./)).toBeInTheDocument();
    expect(screen.getByText(/Last score 3 of 5/)).toBeInTheDocument();
    expect(screen.getByText(/your earlier Results are kept/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Take it again/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /minute timer/ })).toBeNull();
  });

  it("says once, the estimated band, or no score when the Result had none", () => {
    show(OPEN, undefined, { times: 1, last: { kind: "band", band: 6.5 } });
    expect(screen.getByText(/You have taken this once\./)).toBeInTheDocument();
    expect(screen.getByText(/Last score est\. band 6\.5/)).toBeInTheDocument();
  });

  it("names no score for a Writing Express Mock", () => {
    show(OPEN, undefined, { times: 3, last: null });
    expect(screen.getByText(/You have taken this 3 times\./)).toBeInTheDocument();
    expect(screen.queryByText(/Last score/)).toBeNull();
  });

  it("keeps the first-time button for a Test not taken", () => {
    show(OPEN);
    expect(screen.queryByText(/You have taken this/)).toBeNull();
    expect(screen.getByRole("button", { name: /Start the 5-minute timer/ })).toBeInTheDocument();
  });

  it("offers no retake when none is left", () => {
    show(FACTS, undefined, { times: 2, last: { kind: "score", right: 3, total: 5 } });
    expect(screen.queryByRole("button", { name: /Take it again/ })).toBeNull();
  });
});

describe("none left this month (story 56)", () => {
  it("says when more can be taken and, on Basic or a Trial, how to get Premium", () => {
    show(FACTS, "/tests?module=reading");
    expect(screen.queryByRole("button", { name: /Start/ })).toBeNull();
    expect(screen.getByText(/The count starts again on 1 January/)).toBeInTheDocument();
    expect(screen.getByText(/Premium comes with more mocks/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the Tiers" })).toHaveAttribute("href", "/tiers");
    expect(screen.getByRole("link", { name: "Back to Tests" })).toHaveAttribute(
      "href",
      "/tests?module=reading",
    );
  });

  it("offers no Premium to a Student who already pays", () => {
    show({
      ...FACTS,
      decision: { ok: false, reason: "none-left", restartsAt: new Date(), offerPremium: false },
    });
    expect(screen.queryByRole("link", { name: "See the Tiers" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Tests" })).toHaveAttribute("href", "/tests");
  });
});
