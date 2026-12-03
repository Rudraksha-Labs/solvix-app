import { render, screen, within } from "@testing-library/react";

import { AllowancePanel, type AllowanceShown } from "./allowance-panel";

const line = (kind: "express" | "module" | "full", total: number, left: number) => ({
  kind,
  total,
  used: total - left,
  left,
  comesWith: null,
});

const SHOWN: AllowanceShown = {
  restartsOn: "1 January",
  kinds: [line("express", 8, 3), line("module", 20, 17), line("full", 5, 5)],
};

describe("the Monthly Allowance on Home (story 34)", () => {
  it("says each mock started uses one, and when the count starts again", () => {
    render(<AllowancePanel allowance={SHOWN} />);
    const panel = screen.getByRole("region", { name: "Monthly Allowance" });
    expect(panel).toHaveTextContent(
      "Each mock you start uses one. The count starts again on 1 January.",
    );
  });

  it("shows what is left of each kind, in words for everyone", () => {
    render(<AllowancePanel allowance={SHOWN} />);
    expect(screen.getByRole("img", { name: "Express Mocks: 3 of 8 left" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Module Mocks: 17 of 20 left" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Full Mocks: 5 of 5 left" })).toBeVisible();
  });

  it("draws a coin a mock up to 12, the used ones empty", () => {
    render(<AllowancePanel allowance={SHOWN} />);
    const express = screen.getByRole("img", { name: /^Express Mocks/ });
    expect(express.querySelectorAll("[data-coin]")).toHaveLength(8);
    expect(express.querySelectorAll('[data-coin="used"]')).toHaveLength(5);
  });

  it("draws one bar above 12, filled as far as what is left", () => {
    render(<AllowancePanel allowance={SHOWN} />);
    const moduleRow = screen.getByRole("img", { name: /^Module Mocks/ });
    expect(moduleRow.querySelectorAll("[data-coin]")).toHaveLength(0);
    expect(moduleRow.querySelector("[data-left]")).toHaveAttribute("width", "85");
  });

  it("names the Tier a kind comes with when there are none, or says no Tier has it", () => {
    const allowance: AllowanceShown = {
      restartsOn: "1 January",
      kinds: [
        line("express", 8, 8),
        { ...line("module", 0, 0), comesWith: "Plus" },
        line("full", 0, 0),
      ],
    };
    render(<AllowancePanel allowance={allowance} />);
    expect(screen.getByRole("img", { name: "Module Mocks: Comes with Plus" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Full Mocks: Not on any Tier yet" })).toBeVisible();
  });

  it("marks Full Mocks as coming soon (story 68)", () => {
    render(<AllowancePanel allowance={SHOWN} />);
    const panel = screen.getByRole("region", { name: "Monthly Allowance" });
    const full = within(panel).getByText("Full Mocks").closest("[data-kind]");
    expect(full).toHaveTextContent("Coming soon");
  });

  it("shows a name typed with markup as plain words", () => {
    const allowance: AllowanceShown = {
      ...SHOWN,
      kinds: [
        line("express", 8, 8),
        { ...line("module", 0, 0), comesWith: "<b>Plus</b>" },
        line("full", 1, 1),
      ],
    };
    render(<AllowancePanel allowance={allowance} />);
    expect(screen.getByRole("img", { name: "Module Mocks: Comes with <b>Plus</b>" })).toBeVisible();
  });
});
