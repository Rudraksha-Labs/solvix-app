import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";

import { DecidedList } from "./decided-list";
import { WaitingList } from "./waiting-list";
import type { DecidedRow, WaitingRow } from "./words";

// Ticket 15 (stories 199 to 202; prototype: Admin, Consultancy links): each waiting link has
// Approve, whose dialog says what approving does and when the Trial ends, and Reject, whose
// reason is checked before anything is sent; decided links say who decided and what came of it.

const actions = vi.hoisted(() => ({ approveLinkAction: vi.fn(), rejectLinkAction: vi.fn() }));
vi.mock("../actions", () => actions);

const LINK = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const ENDS = new Date("2026-12-13T06:00:00Z");
const ROW: WaitingRow = {
  linkId: LINK,
  name: "Kabita Magar",
  email: "kabita@example.com",
  joinedAt: new Date("2026-11-30T06:00:00Z"),
  consultancy: "Himal Education",
  codeActive: false,
  partnerCode: "HIMAL26",
  askedAt: new Date("2026-12-01T06:00:00Z"),
  offer: { kind: "trial", tierName: "Plus", tierRank: 1, days: 3, endsAt: ENDS },
};

function shown(row: WaitingRow = ROW) {
  return render(
    <ToastProvider>
      <WaitingList rows={[row]} freeTier="Basic" />
    </ToastProvider>,
  );
}

beforeEach(() => {
  actions.approveLinkAction.mockReset();
  actions.rejectLinkAction.mockReset();
});

describe("the waiting links (story 199)", () => {
  it("shows the Student, the code entered and a code switched off since", () => {
    shown();
    const row = screen.getByRole("row", { name: /Kabita Magar/ });
    expect(row).toHaveTextContent("kabita@example.com");
    expect(row).toHaveTextContent("HIMAL26");
    expect(row).toHaveTextContent("Its code is switched off");
    expect(row).toHaveTextContent("1 Dec 2026");
  });

  it("says when none are waiting", () => {
    render(<WaitingList rows={[]} freeTier="Basic" />);
    expect(screen.getByText(/All done\. A new link appears here/)).toBeInTheDocument();
  });
});

describe("approving (story 200)", () => {
  it("says it links the Student and starts the Trial, with its end, then approves", async () => {
    actions.approveLinkAction.mockResolvedValue({
      ok: true,
      data: {
        ok: true,
        consultancy: "Himal Education",
        trial: { tierName: "Plus", days: 3, endsAt: ENDS },
        noTrial: null,
      },
    });
    shown();
    fireEvent.click(screen.getByRole("button", { name: "Approve Kabita Magar's link" }));
    const dialog = screen.getByRole("dialog", { name: "Approve Kabita Magar's Consultancy link?" });
    expect(dialog).toHaveTextContent("Links the Student and starts a 3-day Plus Trial.");
    expect(dialog).toHaveTextContent("13 Dec 2026");
    expect(dialog).toHaveTextContent("After that the Student is on Basic");
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and start the Trial" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    const sent: unknown = actions.approveLinkAction.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? Object.fromEntries(sent.entries()) : null).toEqual({
      linkId: LINK,
    });
    expect(await screen.findByText(/Approved\. Kabita Magar is linked/)).toBeInTheDocument();
  });

  it("says why no Trial starts for a paying Student", () => {
    shown({ ...ROW, offer: { kind: "paying", tierName: "Max" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve Kabita Magar's link" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("No Trial starts: they are already paying for Max.");
    expect(within(dialog).getByRole("button", { name: "Approve the link" })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("The Trial ends");
  });

  it("keeps the dialog open with the reason when another Admin decided first", async () => {
    actions.approveLinkAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "decided" },
    });
    shown();
    fireEvent.click(screen.getByRole("button", { name: "Approve Kabita Magar's link" }));
    fireEvent.click(screen.getByRole("button", { name: "Approve and start the Trial" }));
    const alert = await within(screen.getByRole("dialog")).findByRole("alert");
    expect(alert).toHaveTextContent("Another Admin has decided this link already.");
  });
});

describe("rejecting (story 201)", () => {
  it("asks for a reason first and sends nothing without one", () => {
    shown();
    fireEvent.click(screen.getByRole("button", { name: "Reject Kabita Magar's link" }));
    const dialog = screen.getByRole("dialog", { name: "Reject Kabita Magar's Consultancy link?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject the link" }));
    expect(within(dialog).getByLabelText("Reason")).toHaveAttribute("aria-invalid", "true");
    expect(dialog).toHaveTextContent("Write a reason. The Student reads it.");
    expect(actions.rejectLinkAction).not.toHaveBeenCalled();
  });

  it("sends the reason and closes", async () => {
    actions.rejectLinkAction.mockResolvedValue({
      ok: true,
      data: { ok: true, consultancy: "Himal Education" },
    });
    shown();
    fireEvent.click(screen.getByRole("button", { name: "Reject Kabita Magar's link" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Not one of their students" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject the link" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    const sent: unknown = actions.rejectLinkAction.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? Object.fromEntries(sent.entries()) : null).toEqual({
      linkId: LINK,
      reason: "Not one of their students",
    });
  });
});

describe("decided links (story 202)", () => {
  const ROWS: DecidedRow[] = [
    {
      linkId: "a",
      name: "Ram Thapa",
      consultancy: "Himal Education",
      state: "rejected",
      decidedBy: "Bikash Admin",
      decidedAt: ENDS,
      reason: "Not known",
      trial: null,
    },
    {
      linkId: "b",
      name: "Kabita Magar",
      consultancy: "Himal Education",
      state: "approved",
      decidedBy: "Bikash Admin",
      decidedAt: ENDS,
      reason: null,
      trial: { tierName: "Plus", days: 3 },
    },
  ];

  it("shows each decision in words, who decided, when and the outcome", () => {
    render(<DecidedList rows={ROWS} />);
    const rejected = screen.getByRole("row", { name: /Ram Thapa/ });
    expect(rejected).toHaveTextContent("Rejected");
    expect(rejected).toHaveTextContent("Bikash Admin");
    expect(rejected).toHaveTextContent("Not linked. Reason given to the Student: Not known");
    expect(screen.getByRole("row", { name: /Kabita Magar/ })).toHaveTextContent(
      "Linked. A 3-day Plus Trial started.",
    );
  });

  it("says when none are decided", () => {
    render(<DecidedList rows={[]} />);
    expect(screen.getByText("No link has been decided yet.")).toBeInTheDocument();
  });
});
