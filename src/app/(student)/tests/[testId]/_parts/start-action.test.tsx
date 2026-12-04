import { render, screen } from "@testing-library/react";

import type { StartFacts } from "@/modules/attempts";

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

function show(facts: StartFacts, back?: string): void {
  render(
    <StartAction
      facts={facts}
      confirmed
      restartsOn="1 January"
      start={vi.fn()}
      {...(back === undefined ? {} : { back })}
    />,
  );
}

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
