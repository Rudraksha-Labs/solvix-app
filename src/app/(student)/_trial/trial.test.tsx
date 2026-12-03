import { fireEvent, render, screen } from "@testing-library/react";

import { LinkLine } from "./link-line";
import { TrialCard, type RunningTrial } from "./trial-card";
import { TrialEnded } from "./trial-ended";

// Ticket 15 (stories 25, 27 and 29; prototype: Home with a waiting link, during a Trial and after
// it): the quiet line, the Trial's card and the line shown once when it ended.

const TRIAL: RunningTrial = {
  tierName: "Plus",
  rank: 1,
  days: 3,
  daysLeft: 2,
  endsAt: new Date("2026-12-13T06:00:00Z"),
  gives: ["20 Module Mocks this month", "An estimated Band Score", "Criterion bands", "Fourth"],
};

describe("the Trial's card on Home (story 27)", () => {
  it("shows where it came from, its Tier marked as a Trial, the days left and what it gives", () => {
    render(<TrialCard trial={TRIAL} consultancy="Himal Education" />);
    const card = screen.getByRole("region", { name: "2 days of Plus left" });
    expect(card).toHaveTextContent("Your Trial, from Himal Education");
    expect(card).toHaveTextContent("Trial");
    expect(screen.getByRole("img", { name: "1 of 3 days used" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Day 2 of 3 · ends 13 Dec 2026");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(card).toHaveTextContent("Use it while it lasts");
    expect(screen.getByRole("link", { name: /Open the Tests/ })).toHaveAttribute("href", "/tests");
    expect(screen.getByRole("link", { name: "Keep Plus after the Trial" })).toHaveAttribute(
      "href",
      "/tiers",
    );
  });

  it("says on the last day that it ends today", () => {
    render(<TrialCard trial={{ ...TRIAL, daysLeft: 0 }} consultancy={null} />);
    expect(screen.getByRole("heading", { name: "Your Plus Trial ends today" })).toBeVisible();
    expect(screen.getByText("Today is the last day · ends 13 Dec 2026")).toBeVisible();
    expect(screen.getByText(/Use it today/)).toBeVisible();
    expect(screen.getByText("Your Trial")).toBeVisible();
  });
});

describe("the line when the Trial ended (story 29)", () => {
  it("is recorded seen once it is shown, and can be dismissed", () => {
    const seen = vi.fn(() => Promise.resolve({ ok: true }));
    const { rerender } = render(<TrialEnded line="Your Trial has ended." seen={seen} />);
    rerender(<TrialEnded line="Your Trial has ended." seen={seen} />);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({});
    expect(screen.getByRole("status")).toHaveTextContent("Your Trial has ended.");
    expect(screen.getByRole("link", { name: "See the Tiers" })).toHaveAttribute("href", "/tiers");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stays on the page when recording fails", () => {
    render(<TrialEnded line="Ended." seen={() => Promise.reject(new Error("offline"))} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

describe("the line while a link waits (story 25)", () => {
  it("names the Consultancy and leads to Settings", () => {
    render(<LinkLine consultancy="Himal Education" />);
    expect(
      screen.getByText(/Your link to Himal Education is waiting for an Admin to approve it\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See it" })).toHaveAttribute(
      "href",
      "/settings/consultancy",
    );
  });
});
