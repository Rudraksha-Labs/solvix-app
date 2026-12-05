import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";

import type { SupportRowShown, TicketShown } from "./load";
import { TicketDetail } from "./ticket-detail";
import { TicketList } from "./ticket-list";

// Ticket 42 (stories 253 to 256; prototype: Admin, Support): the list of tickets with the
// number, the Student, the subject, the first line, the status as a word and a shape and the age,
// a calm line when nothing matches; one ticket with the Student, where it came from with the
// Test, the device, the screenshot and the conversation naming the Admin; replying, marking in
// progress, resolving with a required note and reopening. Ticket text is plain text.

const actions = vi.hoisted(() => ({
  replyToTicketAction: vi.fn(),
  markTicketInProgressAction: vi.fn(),
  resolveTicketAction: vi.fn(),
  reopenTicketAction: vi.fn(),
}));
vi.mock("../actions", () => actions);
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const SHAPED = '<img src=x onerror="alert(1)"><b>bold</b>';
const DONE = { ok: true, data: { ok: true } };

const ROW: SupportRowShown = {
  id: ID,
  number: "ST-1041",
  href: "/admin/support?open=ST-1041",
  student: "Kabita Magar",
  subject: "A test or a question",
  status: "in-progress",
  title: SHAPED,
  from: "A Result: Night markets, question 7",
  age: "3 h",
};

const TICKET: TicketShown = {
  id: ID,
  number: 1041,
  numberText: "ST-1041",
  title: "The recording stops",
  status: "open",
  subject: "A test or a question",
  student: { id: "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f", name: "Kabita", email: "k@example.com" },
  opened: "Today, 11:05",
  from: "A Result: Night markets, question 7",
  testHref: "/admin/tests/5a1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f",
  device: "Chrome on Android, 390 px wide",
  screenshotHref: "/api/support-tickets/ST-1041/screenshot",
  resolved: null,
  messages: [
    { id: "m1", kind: "student", who: "Kabita", text: SHAPED, when: "Today, 11:05", at: "x" },
    { id: "m2", kind: "event", who: "Bikash", text: "Marked in progress", when: "Today", at: "x" },
    { id: "m3", kind: "admin", who: "Bikash", text: "Looking now.", when: "Today", at: "x" },
  ],
  listHref: "/admin/support",
};

function opened(ticket: TicketShown = TICKET) {
  return render(
    <ToastProvider>
      <TicketDetail ticket={ticket} />
    </ToastProvider>,
  );
}

function sentOf(mock: ReturnType<typeof vi.fn>): unknown {
  const sent: unknown = mock.mock.calls[0]?.[1];
  return sent instanceof FormData ? Object.fromEntries(sent.entries()) : null;
}

beforeEach(() => {
  Object.values(actions).forEach((mock) => mock.mockReset().mockResolvedValue(DONE));
  router.refresh.mockReset();
});

describe("the list (story 253)", () => {
  it("shows each ticket's number, Student, subject, title as plain text, status and age", () => {
    render(<TicketList rows={[ROW]} openId={ID} filtered={false} />);
    const link = screen.getByRole("link", { name: /ST-1041/ });
    expect(link).toHaveAttribute("href", "/admin/support?open=ST-1041");
    expect(link).toHaveAttribute("aria-current", "true");
    for (const words of ["Kabita Magar", "A test or a question", "In progress", "3 h", SHAPED])
      expect(link).toHaveTextContent(words);
    expect(link.querySelector("img, b")).toBeNull();
  });

  it("says so calmly when nothing matches, or nothing has come in", () => {
    const { rerender } = render(<TicketList rows={[]} openId={null} filtered />);
    expect(screen.getByText("No tickets match these filters.")).toBeVisible();
    rerender(<TicketList rows={[]} openId={null} filtered={false} />);
    expect(screen.getByText(/No tickets yet/)).toBeVisible();
  });
});

describe("one ticket (stories 254 and 256)", () => {
  it("shows the Student, where it came from with the Test, the device and the screenshot", () => {
    opened();
    expect(screen.getByRole("link", { name: "Kabita" })).toHaveAttribute(
      "href",
      `/admin/students/${TICKET.student.id}`,
    );
    expect(
      screen.getByRole("link", { name: "Open this Test in the Question Bank" }),
    ).toHaveAttribute("href", TICKET.testHref);
    expect(screen.getByText("Chrome on Android, 390 px wide")).toBeVisible();
    expect(screen.getByRole("img", { name: "Screenshot from Kabita" })).toBeVisible();
    expect(screen.getByRole("link", { name: "View larger" })).toHaveAttribute(
      "href",
      TICKET.screenshotHref,
    );
  });

  it("shows the conversation as plain text, naming the Admin on the admin side", () => {
    opened();
    const conversation = screen.getByRole("list", { name: "Conversation" });
    expect(conversation).toHaveTextContent(SHAPED);
    expect(conversation.querySelector("img, b:not(:first-child)")).toBeNull();
    expect(within(conversation).getByText(/Marked in progress/)).toBeVisible();
    expect(conversation).toHaveTextContent("Bikash (Admin)");
    expect(screen.getByText(/never your name/)).toBeVisible();
  });
});

describe("answering a ticket (story 255)", () => {
  it("sends a reply, refusing an empty one, and says the Student sees it", async () => {
    opened();
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    expect(await screen.findByText("Write a reply first.")).toBeVisible();
    expect(actions.replyToTicketAction).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Reply to Kabita"), { target: { value: "Try now." } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => {
      expect(sentOf(actions.replyToTicketAction)).toEqual({ ticketId: ID, text: "Try now." });
    });
    expect(
      await screen.findByText("Reply sent. Kabita sees it in My tickets and Notifications."),
    ).toBeVisible();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("marks an Open ticket in progress", async () => {
    opened();
    fireEvent.click(screen.getByRole("button", { name: "Mark in progress" }));
    await waitFor(() => {
      expect(sentOf(actions.markTicketInProgressAction)).toEqual({ ticketId: ID });
    });
    expect(await screen.findByText("ST-1041 is in progress. Kabita is told.")).toBeVisible();
  });

  it("offers no Mark in progress on a ticket already in progress", () => {
    opened({ ...TICKET, status: "in-progress" });
    expect(screen.queryByRole("button", { name: "Mark in progress" })).toBeNull();
  });

  it("resolves with a note, which is required", async () => {
    opened();
    fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    const dialog = await screen.findByRole("dialog", { name: "Resolve ST-1041" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));
    expect(await within(dialog).findByText("Write a short note on what was done.")).toBeVisible();
    expect(actions.resolveTicketAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("What was done"), {
      target: { value: "Uploaded it again." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));
    await waitFor(() => {
      expect(sentOf(actions.resolveTicketAction)).toEqual({
        ticketId: ID,
        note: "Uploaded it again.",
      });
    });
    expect(await screen.findByText("ST-1041 resolved. Kabita is told.")).toBeVisible();
  });

  it("shows a resolved ticket's note and reopens it", async () => {
    const resolved = { line: "Resolved by Bikash, Today, 12:00", note: SHAPED };
    opened({ ...TICKET, status: "resolved", resolved });
    expect(screen.getByRole("note")).toHaveTextContent(
      `Resolved by Bikash, Today, 12:00: ${SHAPED}`,
    );
    expect(screen.queryByRole("button", { name: "Send reply" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    await waitFor(() => {
      expect(sentOf(actions.reopenTicketAction)).toEqual({ ticketId: ID });
    });
    expect(await screen.findByText("ST-1041 is open again. Kabita is told.")).toBeVisible();
  });

  it("says why when the server refuses, and changes nothing on the page", async () => {
    actions.reopenTicketAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "refused" },
    });
    opened({ ...TICKET, status: "resolved", resolved: { line: "Resolved by Kabita", note: null } });
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    expect(
      await screen.findAllByText("This ticket changed. Reload the page to see it."),
    ).not.toHaveLength(0);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
