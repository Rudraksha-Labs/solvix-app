import { render, screen } from "@testing-library/react";

import { TierBadge, TierChip } from "./tier-badge";

describe("the Tier badge at the top (story 43, design system 10.12)", () => {
  it("opens the Tiers page and says so", () => {
    render(<TierChip tier={{ name: "Basic", rank: 0 }} />);
    const link = screen.getByRole("link", { name: "Your Tier: Basic. See Tiers" });
    expect(link).toHaveAttribute("href", "/tiers");
    expect(link).toHaveTextContent("Basic");
  });

  it("shows the free Tier plain, with no dot or mark", () => {
    render(<TierChip tier={{ name: "Basic", rank: 0 }} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("data-rank", "0");
    expect(link.querySelector("[data-tier-mark]")).toBeNull();
  });

  it.each([
    [1, "gem"],
    [2, "crown"],
  ] as const)("gives a paid Tier of rank %i its own mark, the %s", (rank, mark) => {
    render(<TierChip tier={{ name: "Paid", rank }} />);
    const link = screen.getByRole("link", { name: "Your Tier: Paid. See Tiers" });
    expect(link).toHaveAttribute("data-rank", String(rank));
    expect(link.querySelector(`[data-tier-mark="${mark}"]`)).not.toBeNull();
  });

  it("shows whatever name the Settings give, styled by rank alone (DS-9)", () => {
    render(<TierChip tier={{ name: "Gold <b>", rank: 2 }} />);
    expect(screen.getByRole("link", { name: "Your Tier: Gold <b>. See Tiers" })).toBeVisible();
  });
});

describe("the Tier badge in a page (design system 10.12)", () => {
  it("is the Tier's name, with the mark of a paid Tier", () => {
    render(<TierBadge tier={{ name: "Max", rank: 2 }} />);
    const badge = screen.getByText("Max").closest("[data-rank]");
    expect(badge).toHaveAttribute("data-rank", "2");
    expect(badge?.querySelector('[data-tier-mark="crown"]')).not.toBeNull();
  });
});

describe("the Trial mark (ticket 14, design system 10.12)", () => {
  it("adds the word Trial beside the Trial Tier's name, and says so", () => {
    render(<TierChip tier={{ name: "Plus", rank: 1, trial: true }} />);
    const link = screen.getByRole("link", { name: "Your Tier: Plus, on a Trial. See Tiers" });
    expect(link).toHaveAttribute("data-trial", "on");
    expect(link.querySelector("[data-trial-mark]")).toHaveTextContent("Trial");
  });

  it("shows no Trial mark off a Trial", () => {
    render(<TierChip tier={{ name: "Plus", rank: 1, trial: false }} />);
    expect(screen.getByRole("link").querySelector("[data-trial-mark]")).toBeNull();
  });

  it("marks a Trial in a page too", () => {
    render(<TierBadge tier={{ name: "Plus", rank: 1, trial: true }} />);
    expect(screen.getByText("Trial")).toHaveAttribute("data-trial-mark");
  });
});
