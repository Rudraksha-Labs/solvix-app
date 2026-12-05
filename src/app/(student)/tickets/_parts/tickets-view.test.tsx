import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { ActionResult } from "@/lib/entry/server";

import { TicketView } from "./ticket-view";
import type { TicketActs } from "./ticket-actions";
import { TicketsList } from "./tickets-list";
import type { ShownRow, ShownTicket } from "./words";

// Ticket 41 (stories 169 to 171 and 271): My tickets and one ticket in the browser. Each status
// is a word and a shape; Solvix Support signs every Admin part; a reply is checked here first;
// "This is fixed" while open and "Reopen" once resolved.

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/tickets", useRouter: () => router }));

const ROW: ShownRow = {
  id: "t1",
  number: "ST-1041",
  href: "/tickets/ST-1041",
  subject: "A test or a question",
  title: "The audio stopped in Part 2",
  when: "Today, 10:05",
  at: "2026-12-05T04:20:00.000Z",
  status: "in-progress",
  last: { who: "Solvix Support", text: "Which browser was it?" },
};

const TICKET: ShownTicket = {
  ...{
    id: "4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11",
    number: "ST-1041",
    subject: "A test or a question",
  },
  ...{ title: "The audio stopped in Part 2", when: "Today, 10:05", at: ROW.at, status: "open" },
  from: "A Result: Night markets, question 7",
  device: "Chrome on Android, 390 px wide",
  fromHref: "/results/a1",
  screenshotHref: "/api/support-tickets/ST-1041/screenshot",
  resolved: null,
  messages: [
    {
      id: "m1",
      kind: "mine",
      who: "You",
      text: "The audio stopped <b>in</b> Part 2",
      when: "Today, 10:05",
      at: ROW.at,
    },
    {
      id: "m2",
      kind: "support",
      who: "Solvix Support",
      text: "Which browser was it?",
      when: "Today, 10:20",
      at: ROW.at,
    },
    {
      id: "m3",
      kind: "event",
      who: "Solvix Support",
      text: "Marked in progress",
      when: "Today, 10:21",
      at: ROW.at,
    },
  ],
};

const OK: ActionResult<{ ok: true }> = { ok: true, data: { ok: true } };

function acts(): TicketActs & { [K in keyof TicketActs]: ReturnType<typeof vi.fn> } {
  return {
    reply: vi.fn(() => Promise.resolve(OK)),
    fixed: vi.fn(() => Promise.resolve(OK)),
    reopen: vi.fn(() => Promise.resolve(OK)),
  };
}

describe("My tickets (story 169)", () => {
  it("lists each ticket with its number, subject, when, title, last words and status as a word and a shape", () => {
    render(
      <TicketsList rows={[ROW, { ...ROW, id: "t2", number: "ST-1040", status: "resolved" }]} />,
    );
    const list = screen.getByRole("list", { name: "Your tickets, newest first" });
    const [first, second] = within(list).getAllByRole("link");
    expect(first).toHaveAttribute("href", "/tickets/ST-1041");
    expect(first).toHaveTextContent(
      "ST-1041A test or a questionToday, 10:05The audio stopped in Part 2Solvix Support: Which browser was it?In progress",
    );
    expect(first?.querySelector("svg")).not.toBeNull();
    expect(second).toHaveTextContent("Resolved");
    expect(screen.getByText("1 open. Problems you reported, newest first.")).toBeInTheDocument();
  });

  it("says where the Help button is when there are none", () => {
    render(<TicketsList rows={[]} />);
    expect(screen.getByRole("heading", { name: "No tickets yet" })).toBeInTheDocument();
    expect(
      screen.getByText("If something does not work, press Help at the bottom right of any page."),
    ).toBeInTheDocument();
  });
});

describe("one ticket (stories 169 to 171)", () => {
  it("shows the conversation as plain text, signed You and Solvix Support, events as lines", () => {
    render(<TicketView ticket={TICKET} acts={acts()} />);
    const conversation = screen.getByRole("list", { name: "Conversation" });
    expect(conversation).toHaveTextContent("You Today, 10:05The audio stopped <b>in</b> Part 2");
    expect(conversation).toHaveTextContent("Solvix Support Today, 10:20Which browser was it?");
    expect(conversation).toHaveTextContent("Marked in progress · Solvix Support, Today, 10:21");
    expect(conversation.querySelector("b b")).toBeNull();
  });

  it("says where it was sent from, the device, and links the screenshot", () => {
    render(<TicketView ticket={TICKET} acts={acts()} />);
    expect(screen.getByText(/on/, { selector: "p" })).toHaveTextContent(
      "Opened Today, 10:05 on A Result: Night markets, question 7, with a screenshot. Chrome on Android, 390 px wide.",
    );
    expect(screen.getByRole("link", { name: "Open the screenshot" })).toHaveAttribute(
      "href",
      TICKET.screenshotHref,
    );
    expect(screen.getByRole("link", { name: "My tickets" })).toHaveAttribute("href", "/tickets");
    expect(screen.getByRole("link", { name: "Open the Result" })).toHaveAttribute(
      "href",
      "/results/a1",
    );
  });

  it("asks for a reply before sending one, then sends it and shows the ticket again", async () => {
    const given = acts();
    render(<TicketView ticket={TICKET} acts={given} />);
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    expect(await screen.findByText("Write your reply first.")).toBeInTheDocument();
    expect(given.reply).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Add a reply"), {
      target: { value: "Chrome on my phone." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => {
      expect(given.reply).toHaveBeenCalledWith({
        ticketId: TICKET.id,
        text: "Chrome on my phone.",
      });
    });
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
  });

  it("offers This is fixed while open, and Reopen once resolved with when and the note", async () => {
    const given = acts();
    const { unmount } = render(<TicketView ticket={TICKET} acts={given} />);
    fireEvent.click(screen.getByRole("button", { name: "This is fixed" }));
    await waitFor(() => {
      expect(given.fixed).toHaveBeenCalledWith({ ticketId: TICKET.id });
    });
    unmount();
    const resolved = {
      ...TICKET,
      status: "resolved" as const,
      resolved: { line: "Resolved by Solvix Support, Today, 11:00.", note: "We fixed the audio." },
    };
    render(<TicketView ticket={resolved} acts={given} />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Resolved by Solvix Support, Today, 11:00. We fixed the audio.",
    );
    expect(screen.queryByLabelText("Add a reply")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    await waitFor(() => {
      expect(given.reopen).toHaveBeenCalledWith({ ticketId: TICKET.id });
    });
  });

  it("says when the ticket changed and the action was refused", async () => {
    const given = acts();
    given.fixed.mockResolvedValue({ ok: true, data: { ok: false, reason: "refused" } });
    render(<TicketView ticket={TICKET} acts={given} />);
    fireEvent.click(screen.getByRole("button", { name: "This is fixed" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This ticket changed. Reload the page to see it.",
    );
  });
});
