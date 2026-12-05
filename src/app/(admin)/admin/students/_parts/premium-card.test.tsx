import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";

import { PeriodsCard } from "./periods-card";
import type { StudentPremium } from "./premium";
import { PremiumCard } from "./premium-card";

// Ticket 38 (stories 185 and 186; prototype: One Student): an Admin turns Premium on with the
// Tier, the length (the default from Settings) and a note; or, while the Student pays, moves the
// end date or ends it today, each with a reason checked before anything is sent.

const actions = vi.hoisted(() => ({
  turnPremiumOnAction: vi.fn(),
  endPremiumAction: vi.fn(),
  changePremiumEndAction: vi.fn(),
}));
vi.mock("../[id]/actions", () => actions);

const STUDENT = "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";
const DAY = 24 * 60 * 60 * 1000;

const FREE: StudentPremium = {
  studentId: STUDENT,
  name: "Kabita Magar",
  tierNow: { name: "Basic", rank: 0, trial: false },
  paying: null,
  periods: [],
  tiers: [
    { rank: 1, name: "Plus" },
    { rank: 2, name: "Max" },
  ],
  defaultMonths: 3,
  freeTier: "Basic",
};

const PAYING: StudentPremium = {
  ...FREE,
  tierNow: { name: "Plus", rank: 1, trial: false },
  paying: {
    startsAt: new Date(Date.now() - 10 * DAY),
    endsAt: new Date(Date.now() + 5 * DAY),
  },
};

function shown(premium: StudentPremium) {
  return render(
    <ToastProvider>
      <PremiumCard premium={premium} />
    </ToastProvider>,
  );
}

function sentOf(mock: ReturnType<typeof vi.fn>): unknown {
  const sent: unknown = mock.mock.calls[0]?.[1];
  return sent instanceof FormData ? Object.fromEntries(sent.entries()) : null;
}

beforeEach(() => {
  Object.values(actions).forEach((mock) => mock.mockReset());
});

describe("turning Premium on (story 185)", () => {
  it("fills in the default length and asks for a note before sending", async () => {
    actions.turnPremiumOnAction.mockResolvedValue({
      ok: true,
      data: { ok: true, tierName: "Max", endsAt: new Date("2027-03-05T06:00:00Z") },
    });
    shown(FREE);
    expect(screen.getByText("No Premium Period.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Turn Premium on" }));
    const dialog = screen.getByRole("dialog", { name: "Turn Premium on for Kabita Magar" });
    expect(within(dialog).getByLabelText("Length of the Premium Period")).toHaveValue("3");
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn Premium on" }));
    expect(await within(dialog).findByText(/Write a note/)).toBeInTheDocument();
    expect(actions.turnPremiumOnAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Tier"), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText("Note"), {
      target: { value: "Paid in cash at the office." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn Premium on" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sentOf(actions.turnPremiumOnAction)).toEqual({
      studentId: STUDENT,
      tierRank: "2",
      months: "3",
      note: "Paid in cash at the office.",
    });
    expect(await screen.findByText("Kabita Magar has Max until 5 Mar 2027.")).toBeInTheDocument();
  });

  it("says a Trial is not a Premium Period", () => {
    shown({ ...FREE, tierNow: { name: "Plus", rank: 1, trial: true } });
    expect(screen.getByText("A Trial, not a Premium Period.")).toBeInTheDocument();
  });
});

describe("while the Student pays (story 186)", () => {
  it("shows the dates and the days left, and no way to turn Premium on again", () => {
    shown(PAYING);
    expect(screen.getByText("5 days left")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Turn Premium on" })).not.toBeInTheDocument();
  });

  it("moves the end date with a reason", async () => {
    actions.changePremiumEndAction.mockResolvedValue({
      ok: true,
      data: { ok: true, endsAt: new Date("2027-02-10T06:00:00Z") },
    });
    shown(PAYING);
    fireEvent.click(screen.getByRole("button", { name: "Change the end date" }));
    const dialog = screen.getByRole("dialog", { name: "Change the end date" });
    fireEvent.change(within(dialog).getByLabelText("New end date"), {
      target: { value: "2027-02-10" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change the end date" }));
    expect(await within(dialog).findByText("Write a reason first.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Office closed" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change the end date" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sentOf(actions.changePremiumEndAction)).toEqual({
      studentId: STUDENT,
      endsOn: "2027-02-10",
      reason: "Office closed",
    });
  });

  it("ends it today after saying what it takes away, keeping the dialog on a refusal", async () => {
    actions.endPremiumAction.mockResolvedValue({ ok: true, data: { ok: false, reason: "none" } });
    shown(PAYING);
    fireEvent.click(screen.getByRole("button", { name: "End early" }));
    const dialog = screen.getByRole("dialog", { name: "End Kabita Magar's Premium today?" });
    expect(dialog).toHaveTextContent("goes back to Basic at once and loses Plus");
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Refunded the payment" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "End Premium today" }));
    expect(await within(dialog).findByText(/no Premium now/)).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("the Premium Periods (story 184)", () => {
  it("lists each with who turned it on and the note, or says there were none", () => {
    const { rerender } = render(
      <PeriodsCard
        periods={[
          {
            id: "p",
            tier: { name: "Max", rank: 2 },
            startsAt: new Date("2026-12-05T06:00:00Z"),
            endsAt: new Date("2027-01-05T06:00:00Z"),
            by: "Bikash Admin",
            note: "Approved Premium Request",
          },
        ]}
      />,
    );
    expect(screen.getByRole("row", { name: /Max/ })).toHaveTextContent(
      "5 Dec 20265 Jan 2027Bikash AdminApproved Premium Request",
    );
    rerender(<PeriodsCard periods={[]} />);
    expect(screen.getByText(/never had Premium/)).toBeInTheDocument();
  });
});
