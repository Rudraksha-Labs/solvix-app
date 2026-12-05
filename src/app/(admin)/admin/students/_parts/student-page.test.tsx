import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

import { ToastProvider } from "@/components/toast/toast";

import { AccountButton, ExtraMocksButton } from "./account-buttons";
import { DetailsCard, LinkCard } from "./link-card";
import type { StudentFacts } from "./student";
import { AttemptsCard, HistoryCard } from "./student-cards";

// Ticket 40 (stories 184 and 187 to 191; prototype: One Student): the Consultancy Link and Trial
// with "End the Trial early" or "Start a Trial"; extra mocks; deactivating with a reason checked
// before anything is sent, reactivating; the Attempts opening their Results; the history.

const actions = vi.hoisted(() => ({
  endTrialAction: vi.fn(),
  startTrialAction: vi.fn(),
  extraMocksAction: vi.fn(),
  deactivateStudentAction: vi.fn(),
  reactivateStudentAction: vi.fn(),
  turnPremiumOnAction: vi.fn(),
  endPremiumAction: vi.fn(),
  changePremiumEndAction: vi.fn(),
}));
vi.mock("../[id]/actions", () => actions);

const ID = "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date();
const student = { id: ID, name: "Kabita Magar" };
const account = {
  ...student,
  email: "kabita@example.com",
  joinedAt: new Date("2026-11-02T06:00:00Z"),
  active: true,
  confirmed: true,
};

const LINK = {
  state: "approved",
  consultancy: "Himal Education",
  partnerCode: "HIMAL26",
  askedAt: new Date("2026-11-03T06:00:00Z"),
  decidedAt: new Date("2026-11-04T06:00:00Z"),
  decidedBy: "a",
  decidedByName: "Bikash Admin",
  reason: null,
} as const;

const FACTS: StudentFacts = {
  link: LINK,
  trial: null,
  mayStartTrial: true,
  trialTerms: { tierName: "Plus", tierRank: 1, days: 3, endsAt: new Date(NOW.getTime() + 3 * DAY) },
  allowance: { month: "2026-12", restartsAt: NOW, kinds: [] },
  attempts: { total: 0, page: 1, pages: 1, rows: [] },
  requests: [],
  history: [],
};

function shown(node: ReactNode) {
  return render(<ToastProvider>{node}</ToastProvider>);
}

function sentOf(mock: ReturnType<typeof vi.fn>): unknown {
  const sent: unknown = mock.mock.calls[0]?.[1];
  return sent instanceof FormData ? Object.fromEntries(sent.entries()) : null;
}

beforeEach(() => {
  Object.values(actions).forEach((mock) => mock.mockReset());
});

describe("the Consultancy Link and Trial (stories 184 and 187)", () => {
  it("shows who approved the link and starts a Trial by hand after a reason", async () => {
    actions.startTrialAction.mockResolvedValue({
      ok: true,
      data: { ok: true, tierName: "Plus", endsAt: FACTS.trialTerms.endsAt },
    });
    shown(<LinkCard account={account} facts={FACTS} paying={false} freeTier="Basic" />);
    expect(screen.getByText("Linked")).toBeInTheDocument();
    expect(screen.getByText(/by Bikash Admin/)).toBeInTheDocument();
    expect(screen.getByText("Not had one.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start a Trial" }));
    const dialog = screen.getByRole("dialog", { name: "Start a Trial for Kabita Magar?" });
    expect(dialog).toHaveTextContent("Gives Kabita Magar Plus for 3 days");
    fireEvent.click(within(dialog).getByRole("button", { name: "Start the Trial" }));
    expect(await within(dialog).findByText("Write a reason first.")).toBeInTheDocument();
    expect(actions.startTrialAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Approved before Trials began" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Start the Trial" }));
    await waitFor(() => {
      expect(sentOf(actions.startTrialAction)).toEqual({
        studentId: ID,
        reason: "Approved before Trials began",
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("ends a running Trial after a confirmation, and keeps the refusal in place", async () => {
    actions.endTrialAction.mockResolvedValue({ ok: true, data: { ok: false, reason: "none" } });
    const trial = {
      tierName: "Plus",
      startsAt: new Date(NOW.getTime() - DAY),
      endsAt: new Date(NOW.getTime() + 2 * DAY),
      days: 3,
      running: true,
    };
    const facts = { ...FACTS, trial, mayStartTrial: false };
    shown(<LinkCard account={account} facts={facts} paying={false} freeTier="Basic" />);
    expect(screen.queryByRole("button", { name: "Start a Trial" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "End the Trial early" }));
    const dialog = screen.getByRole("dialog", { name: "End Kabita Magar's Trial today?" });
    expect(dialog).toHaveTextContent("goes back to Basic at once and loses Plus");
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Linked by mistake" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "End the Trial today" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No Trial is running now");
  });

  it("points a waiting link to the Consultancy links page, with no Trial buttons", () => {
    const facts = { ...FACTS, link: { ...LINK, state: "waiting" as const }, mayStartTrial: false };
    shown(<LinkCard account={account} facts={facts} paying={false} freeTier="Basic" />);
    expect(screen.getByRole("link", { name: "Open Consultancy links" })).toHaveAttribute(
      "href",
      "/admin/links",
    );
    expect(screen.getByText("Starts when the link is approved.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the details", () => {
    shown(<DetailsCard account={account} attempts={4} />);
    expect(screen.getByText("kabita@example.com")).toBeInTheDocument();
    expect(screen.getByText("2 Nov 2026")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});

describe("extra mocks (story 188)", () => {
  it("asks for a whole number and a reason before sending", async () => {
    actions.extraMocksAction.mockResolvedValue({
      ok: true,
      data: { ok: true, amount: 2, kind: "module" },
    });
    shown(<ExtraMocksButton student={student} />);
    fireEvent.click(screen.getByRole("button", { name: "Give extra mocks" }));
    const dialog = screen.getByRole("dialog", { name: "Give Kabita Magar extra mocks" });
    fireEvent.change(within(dialog).getByLabelText("How many"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Give extra mocks" }));
    expect(await within(dialog).findByText("Give at least 1 mock.")).toBeInTheDocument();
    expect(actions.extraMocksAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("How many"), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "A recording failed" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Give extra mocks" }));
    await waitFor(() => {
      expect(sentOf(actions.extraMocksAction)).toEqual({
        studentId: ID,
        kind: "module",
        amount: "2",
        reason: "A recording failed",
      });
    });
    expect(await screen.findByText("2 extra Module Mocks given to Kabita Magar.")).toBeVisible();
  });
});

describe("the account (story 189)", () => {
  it("deactivates only after a confirmation with a reason; Escape closes it", async () => {
    actions.deactivateStudentAction.mockResolvedValue({
      ok: true,
      data: { ok: true, name: "Kabita Magar" },
    });
    shown(<AccountButton student={student} active paying />);
    fireEvent.click(screen.getByRole("button", { name: "Deactivate account" }));
    let dialog = screen.getByRole("dialog", { name: "Deactivate Kabita Magar's account?" });
    expect(dialog).toHaveTextContent("their Premium Period keeps running");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Deactivate account" }));
    dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Shared the account" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Deactivate account" }));
    expect(await screen.findByText("Kabita Magar's account is deactivated.")).toBeVisible();
    expect(sentOf(actions.deactivateStudentAction)).toEqual({
      studentId: ID,
      reason: "Shared the account",
    });
  });

  it("reactivates at once: nothing is taken away", async () => {
    actions.reactivateStudentAction.mockResolvedValue({
      ok: true,
      data: { ok: true, name: "Kabita Magar" },
    });
    shown(<AccountButton student={student} active={false} paying={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Reactivate account" }));
    expect(await screen.findByText("Kabita Magar can log in again.")).toBeVisible();
    expect(sentOf(actions.reactivateStudentAction)).toEqual({ studentId: ID });
  });
});

describe("the Attempts and the history (stories 184, 190 and 191)", () => {
  it("lists each Attempt with its figure, a Band Score called an estimate, and its Result", () => {
    const row = {
      attemptId: "att-1",
      title: "Market towns",
      module: "reading",
      kind: "module",
      submittedAt: new Date("2026-12-01T06:00:00Z"),
      secondsTaken: 3000,
      figure: { kind: "band", band: 6.5 },
      attempt: null,
    } as const;
    const attempts = { total: 1, page: 1, pages: 1, rows: [row] };
    shown(<AttemptsCard studentId={ID} attempts={attempts} />);
    expect(screen.getByText("6.5")).toBeInTheDocument();
    expect(screen.getByText("(an estimate)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Result" })).toHaveAttribute(
      "href",
      `/admin/students/${ID}/results/att-1`,
    );
  });

  it("pages through many Attempts, and says when there are none", () => {
    const { unmount } = shown(
      <AttemptsCard studentId={ID} attempts={{ total: 25, page: 2, pages: 3, rows: [] }} />,
    );
    expect(screen.getByRole("link", { name: "Newer" })).toHaveAttribute(
      "href",
      `/admin/students/${ID}?attempts=1`,
    );
    expect(screen.getByRole("link", { name: "Older" })).toHaveAttribute(
      "href",
      `/admin/students/${ID}?attempts=3`,
    );
    unmount();
    shown(<AttemptsCard studentId={ID} attempts={FACTS.attempts} />);
    expect(screen.getByText("No Attempts yet.")).toBeInTheDocument();
  });

  it("shows who did what, when and why, as plain text", () => {
    const history = [
      {
        at: new Date("2026-12-05T06:00:00Z"),
        who: "Bikash Admin",
        what: "Deactivated the account",
        reason: "<b>misuse</b>",
      },
      { at: account.joinedAt, who: "Kabita Magar", what: "Signed up", reason: null },
    ];
    shown(<HistoryCard history={history} />);
    expect(screen.getByText("deactivated the account.")).toBeInTheDocument();
    expect(screen.getByText("Reason: <b>misuse</b>")).toBeInTheDocument();
    expect(screen.getByText("signed up.")).toBeInTheDocument();
  });
});
