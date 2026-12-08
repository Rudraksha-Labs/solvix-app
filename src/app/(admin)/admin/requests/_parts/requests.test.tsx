import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";

import { DecidedList } from "./decided-list";
import { RequestDetail } from "./request-detail";
import type { DecidedRow, OpenRequest, WaitingRow } from "./rows";
import { MoreWaiting, WaitingList } from "./waiting-list";

// Ticket 38 (stories 203 to 207; prototype: Admin, Premium Requests): the waiting requests with
// their kind, one open with the Student's details and the proof, approved with the Tier and the
// length filled in and changeable and the end date updating (an upgrade's fixed), or rejected
// with a reason checked before anything is sent; the decided list says who decided and when.

const actions = vi.hoisted(() => ({ approveRequestAction: vi.fn(), rejectRequestAction: vi.fn() }));
vi.mock("../actions", () => actions);
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const NOW = new Date("2026-12-05T06:00:00Z");

const REQUEST: OpenRequest = {
  id: ID,
  studentId: "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f",
  name: "Kabita Magar",
  email: "kabita@example.com",
  consultancy: "Himal Education",
  tierNow: { name: "Basic", rank: 0, trial: false, endsAt: null },
  kind: "new",
  tier: { name: "Max", rank: 2 },
  amount: 2500,
  note: "Paid by eSewa, ref 2291",
  sentAt: new Date("2026-12-05T04:00:00Z"),
  proof: { href: `/api/premium-requests/${ID}/proof`, picture: true },
  earlier: ["Plus, not approved, sent 1 Dec 2026"],
  approval: {
    kind: "choose",
    askedRank: 2,
    startsAt: NOW,
    defaultMonths: 1,
    tiers: [
      { rank: 1, name: "Plus" },
      { rank: 2, name: "Max" },
    ],
  },
};

function opened(request: OpenRequest = REQUEST) {
  return render(
    <ToastProvider>
      <RequestDetail request={request} now={NOW} />
    </ToastProvider>,
  );
}

function sentOf(mock: ReturnType<typeof vi.fn>): unknown {
  const sent: unknown = mock.mock.calls[0]?.[1];
  return sent instanceof FormData ? Object.fromEntries(sent.entries()) : null;
}

beforeEach(() => {
  actions.approveRequestAction.mockReset();
  actions.rejectRequestAction.mockReset();
  router.push.mockReset();
});

describe("the waiting requests (story 203)", () => {
  const ROW: WaitingRow = {
    id: ID,
    name: "Kabita Magar",
    kind: "renewal",
    tier: { name: "Plus", rank: 1 },
    amount: 1500,
    sentAt: NOW,
  };

  it("shows each with when it was sent, the amount, its kind and the Tier, the open one marked", () => {
    render(<WaitingList rows={[ROW]} openId={ID} />);
    const link = screen.getByRole("link", { name: /Kabita Magar/ });
    expect(link).toHaveTextContent("5 Dec 2026 · Rs 1,500");
    expect(link).toHaveTextContent("Renewal");
    expect(link).toHaveTextContent("Plus");
    expect(link).toHaveAttribute("href", `/admin/requests?open=${ID}`);
    expect(link).toHaveAttribute("aria-current", "true");
  });

  describe("many waiting: six show, the rest behind See more in the page head (owner, 6 and 8 December 2026)", () => {
    const many: WaitingRow[] = ["A", "B", "C", "D", "E", "F", "G", "H"].map((letter, index) => ({
      ...ROW,
      id: `${ID.slice(0, -1)}${String(index)}`,
      name: `Student ${letter}`,
    }));

    it("shows the six oldest under Waiting; the others open in a pop-up from See more", () => {
      render(
        <>
          <MoreWaiting rows={many} openId={null} />
          <WaitingList rows={many} openId={null} />
        </>,
      );
      const waiting = screen.getByRole("region", { name: "Waiting" });
      for (const name of ["Student A", "Student F"])
        expect(
          within(waiting).getByRole("link", { name: (seen) => seen.includes(name) }),
        ).toBeVisible();
      expect(screen.queryByRole("link", { name: /Student G/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "See 2 more" }));
      const popup = screen.getByRole("dialog", { name: "Other waiting requests" });
      for (const name of ["Student G", "Student H"])
        expect(
          within(popup).getByRole("link", { name: (seen) => seen.includes(name) }),
        ).toBeVisible();
    });

    it("closes the pop-up when one of its requests is chosen", () => {
      render(
        <>
          <MoreWaiting rows={many} openId={null} />
          <WaitingList rows={many} openId={null} />
        </>,
      );
      fireEvent.click(screen.getByRole("button", { name: "See 2 more" }));
      const popup = screen.getByRole("dialog", { name: "Other waiting requests" });
      const card = within(popup).getByRole("link", { name: /Student G/ });
      expect(card).toHaveAttribute("href", `/admin/requests?open=${many[6]?.id ?? ""}`);
      fireEvent.click(card);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("offers no See more when six or fewer are waiting", () => {
      render(
        <>
          <MoreWaiting rows={many.slice(0, 6)} openId={null} />
          <WaitingList rows={many.slice(0, 6)} openId={null} />
        </>,
      );
      expect(screen.queryByRole("button", { name: /^See / })).toBeNull();
    });

    it("says one more in the singular", () => {
      render(
        <>
          <MoreWaiting rows={many.slice(0, 7)} openId={null} />
          <WaitingList rows={many.slice(0, 7)} openId={null} />
        </>,
      );
      expect(screen.getByRole("button", { name: "See 1 more" })).toBeInTheDocument();
    });
  });

  it("says when none are waiting", () => {
    render(<WaitingList rows={[]} openId={null} />);
    expect(screen.getByText("All done. New requests appear here.")).toBeInTheDocument();
  });
});

describe("one open request (story 204)", () => {
  it("opens only in its pop-up, so it has no link back to the list", () => {
    opened();
    expect(screen.queryByRole("link", { name: /All waiting requests/ })).toBeNull();
  });

  it("shows the Student's details, the note, earlier requests and the proof full size", () => {
    opened();
    expect(screen.getByRole("heading", { name: /Kabita Magar asks for/ })).toHaveTextContent("Max");
    expect(screen.getByRole("link", { name: "Kabita Magar" })).toHaveAttribute(
      "href",
      `/admin/students/${REQUEST.studentId}`,
    );
    expect(screen.getByText("Himal Education")).toBeInTheDocument();
    expect(screen.getByText("Rs 2,500")).toBeInTheDocument();
    expect(screen.getByText("Paid by eSewa, ref 2291")).toBeInTheDocument();
    expect(screen.getByText("Plus, not approved, sent 1 Dec 2026")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Proof of payment from Kabita Magar" })).toHaveAttribute(
      "src",
      REQUEST.proof.href,
    );
    expect(screen.getByRole("link", { name: "View larger" })).toHaveAttribute("target", "_blank");
  });

  it("offers a PDF proof to open, and says when this is the first request", () => {
    opened({ ...REQUEST, proof: { ...REQUEST.proof, picture: false }, earlier: [], note: null });
    expect(screen.queryByRole("img", { name: /Proof of payment/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the PDF" })).toBeInTheDocument();
    expect(screen.getByText("None: this is their first")).toBeInTheDocument();
    expect(screen.getByText("No note")).toBeInTheDocument();
  });
});

describe("approving (story 205)", () => {
  it("fills in the Tier asked and the default length, and updates the end date as they change", async () => {
    actions.approveRequestAction.mockResolvedValue({
      ok: true,
      data: {
        ok: true,
        kind: "new",
        tierName: "Plus",
        startsAt: NOW,
        endsAt: new Date("2027-03-05T06:00:00Z"),
      },
    });
    opened();
    expect(screen.getByLabelText("Tier")).toHaveValue("2");
    expect(screen.getByLabelText("Length of the Premium Period")).toHaveValue("1");
    expect(screen.getByText("Today, 5 Dec 2026, to 5 Jan 2027")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Length of the Premium Period"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Tier"), { target: { value: "1" } });
    expect(screen.getByText("Today, 5 Dec 2026, to 5 Mar 2027")).toBeInTheDocument();
    expect(
      screen.getByText("The Student asked for Max. You are approving Plus."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve: Plus until 5 Mar 2027" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/admin/requests");
    });
    expect(sentOf(actions.approveRequestAction)).toEqual({
      requestId: ID,
      tierRank: "1",
      months: "3",
    });
    expect(
      await screen.findByText(/Approved\. Kabita Magar has Plus until 5 Mar 2027/),
    ).toBeInTheDocument();
  });

  it("fixes an upgrade to the higher Tier and the current end date", () => {
    const endsAt = new Date("2026-12-25T06:00:00Z");
    opened({
      ...REQUEST,
      kind: "upgrade",
      approval: { kind: "upgrade", from: "Plus", to: "Max", endsAt },
    });
    expect(screen.queryByLabelText("Tier")).not.toBeInTheDocument();
    expect(screen.getByText(/Keeps its end date/)).toHaveTextContent("25 Dec 2026");
    fireEvent.click(
      screen.getByRole("button", { name: "Approve the upgrade: Max until 25 Dec 2026" }),
    );
    expect(sentOf(actions.approveRequestAction)).toEqual({ requestId: ID });
  });

  it("offers only Reject for an upgrade the Student can no longer have", () => {
    opened({ ...REQUEST, kind: "upgrade", approval: { kind: "changed" } });
    expect(screen.getByText(/no longer on the lower paid Tier/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
  });

  it("keeps the request open with the reason when another Admin decided first", async () => {
    actions.approveRequestAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "decided" },
    });
    opened();
    fireEvent.click(screen.getByRole("button", { name: /^Approve: Max/ }));
    expect(
      await screen.findAllByText(/Another Admin has decided this request already/),
    ).not.toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("rejecting (story 206)", () => {
  it("asks for a reason first and sends nothing without one", async () => {
    actions.rejectRequestAction.mockResolvedValue({
      ok: true,
      data: { ok: true, tierName: "Max" },
    });
    opened();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const dialog = screen.getByRole("dialog", { name: "Reject Kabita Magar's request" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject the request" }));
    expect(
      await within(dialog).findByText("Write a reason. The Student reads it."),
    ).toBeInTheDocument();
    expect(actions.rejectRequestAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "The screenshot shows a different amount." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject the request" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(sentOf(actions.rejectRequestAction)).toEqual({
      requestId: ID,
      reason: "The screenshot shows a different amount.",
    });
    expect(router.push).toHaveBeenCalledWith("/admin/requests");
  });

  it("closes with Escape, sending nothing", () => {
    opened();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(actions.rejectRequestAction).not.toHaveBeenCalled();
  });
});

describe("the decided requests (story 207)", () => {
  const ROWS: DecidedRow[] = [
    {
      id: "a",
      name: "Sita Gurung",
      tier: { name: "Max", rank: 2 },
      state: "approved",
      decidedBy: "Bikash Admin",
      decidedAt: NOW,
      outcome: "Until 5 Jan 2027",
    },
    {
      id: "b",
      name: "Ram Thapa",
      tier: { name: "Plus", rank: 1 },
      state: "rejected",
      decidedBy: "Bikash Admin",
      decidedAt: NOW,
      outcome: "The amount is wrong",
    },
  ];

  it("says each decision in words with an icon, who decided and when", () => {
    render(<DecidedList rows={ROWS} />);
    const approved = screen.getByRole("row", { name: /Sita Gurung/ });
    expect(approved).toHaveTextContent("Approved");
    expect(approved).toHaveTextContent("Bikash Admin");
    expect(approved).toHaveTextContent("5 Dec 2026");
    expect(approved).toHaveTextContent("Until 5 Jan 2027");
    expect(screen.getByRole("row", { name: /Ram Thapa/ })).toHaveTextContent(
      "RejectedBikash Admin",
    );
  });

  it("says when nothing was decided yet", () => {
    render(<DecidedList rows={[]} />);
    expect(screen.getByText("No request has been decided yet.")).toBeInTheDocument();
  });
});
