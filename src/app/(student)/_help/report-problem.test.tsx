import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { ActionResult } from "@/lib/entry/server";

import { HelpProvider, HelpSpot } from "./help-context";
import { ReportProblem, type OpenOutcome, type SendTicket } from "./report-problem";

// Ticket 41 (stories 165 to 168; design system 10.19): the Help button and "Report a problem" in
// the browser. What it is about and what happened are needed; "Which question?" appears on a
// Result only; the screenshot is optional and checked; the page and device go with it unseen;
// Escape closes it and focus goes back to the Help button.

const nav = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({}) }));
const action = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("./actions", () => ({ openMyTicket: action.send }));

const SENT: ActionResult<OpenOutcome> = {
  ok: true,
  data: { ok: true, ticketId: "t1", number: 1041 },
};

function sender(answer: ActionResult<OpenOutcome> = SENT) {
  return vi.fn<SendTicket>(() => Promise.resolve(answer));
}

function report(spot: Parameters<typeof ReportProblem>[0]["spot"] = {}, send = sender()) {
  render(<ReportProblem open onOpenChange={vi.fn()} spot={spot} send={send} />);
  return send;
}

function write(text: string): void {
  fireEvent.change(screen.getByLabelText("Tell us what happened"), { target: { value: text } });
}

function press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

beforeEach(() => {
  nav.path = "/";
  action.send.mockReset();
  window.history.replaceState(null, "", "/");
});

describe("Report a problem (story 166)", () => {
  it("asks what it is about, what happened and an optional screenshot, with Cancel and Send in one row", () => {
    report();
    const dialog = screen.getByRole("dialog", { name: "Report a problem" });
    expect(
      within(dialog)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual([
      "A test or a question",
      "My Result or Band Score",
      "Premium or payment",
      "My account",
      "Something else",
    ]);
    expect(within(dialog).getByLabelText(/Attach a screenshot/)).toHaveAttribute(
      "accept",
      "image/png,image/jpeg,image/webp",
    );
    expect(dialog).toHaveTextContent("A picture (PNG, JPG or WebP), at most 5 MB.");
    expect(within(dialog).queryByLabelText(/Which question/)).toBeNull();
    const buttons = within(dialog)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(buttons.slice(-2)).toEqual(["Cancel", "Send"]);
  });

  it("needs what it is about and at least 10 characters, saying so, and sends nothing", async () => {
    const send = report();
    write("too short");
    press("Send");
    expect(await screen.findByText("Choose what it is about.")).toBeInTheDocument();
    expect(
      screen.getByText("Write at least 10 characters, so we know what to look at."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Tell us what happened")).toHaveAttribute("aria-invalid", "true");
    expect(send).not.toHaveBeenCalled();
  });

  it("chooses what it is about in advance where the page decides it", () => {
    report({ subject: "premium" });
    expect(screen.getByRole("radio", { name: "Premium or payment" })).toBeChecked();
  });

  it("refuses a screenshot that is too large or not a picture before sending", async () => {
    const send = report({ subject: "test" });
    write("The timer jumped ahead by two minutes.");
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Attach a screenshot/), { target: { files: [big] } });
    press("Send");
    expect(
      await screen.findByText("This picture is over 5 MB. Attach a smaller one."),
    ).toBeInTheDocument();
    const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Attach a screenshot/), { target: { files: [pdf] } });
    press("Send");
    expect(await screen.findByText("Attach a picture: PNG, JPG or WebP.")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("says to wait when the screenshot is one upload too many, sending nothing (ticket 44)", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(Response.json({ error: { code: "rate_limited" } }, { status: 429 })),
    );
    const send = report({ subject: "test" });
    write("The timer jumped ahead by two minutes.");
    const shot = new File([new Uint8Array(8)], "shot.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Attach a screenshot/), { target: { files: [shot] } });
    press("Send");
    expect(await screen.findByText(/several pictures in a short time/)).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("lists the Result's questions and sends the chosen one with the page, Attempt and device", async () => {
    window.history.replaceState(null, "", "/results/a1");
    const send = report({
      subject: "result",
      attemptId: "4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11",
      questions: 3,
    });
    const list = screen.getByLabelText(/Which question/);
    expect(
      within(list)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Not one question", "Question 1", "Question 2", "Question 3"]);
    fireEvent.change(list, { target: { value: "2" } });
    write("Question 2 is marked wrong but I wrote the right word.");
    press("Send");
    await screen.findByRole("status");
    const input = send.mock.calls[0]?.[0];
    expect(input).toMatchObject({
      subject: "result",
      text: "Question 2 is marked wrong but I wrote the right word.",
      context: {
        page: "/results/a1",
        attemptId: "4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11",
        question: 2,
      },
    });
    expect(typeof input?.context.browser).toBe("string");
    expect(Number.isInteger(input?.context.width)).toBe(true);
  });

  it("says it was sent, with the ticket's number and a way to it", async () => {
    report({ subject: "other" });
    write("Something is not right with my account page.");
    press("Send");
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(
      "Sent. Ticket ST-1041 is open. We will reply here and in your Notifications.",
    );
    expect(screen.getByRole("link", { name: "See my tickets" })).toHaveAttribute(
      "href",
      "/tickets/ST-1041",
    );
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(2);
  });

  it("says to wait when the Student sent too many, and what the server refused", async () => {
    report(
      { subject: "other" },
      sender({ ok: true, data: { ok: false, reason: "slow-down", retryAfterSeconds: 600 } }),
    );
    write("Something is not right with my account page.");
    press("Send");
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again in 10 minutes");
  });
});

describe("the Help button (story 165)", () => {
  function frame(children: React.ReactNode = null) {
    render(<HelpProvider>{children}</HelpProvider>);
    return screen.getByRole("button", { name: "Get help or report a problem" });
  }

  it("opens Report a problem, and Escape closes it with focus back on the button", async () => {
    const help = frame();
    expect(help).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(help);
    const dialog = await screen.findByRole("dialog", { name: "Report a problem" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(help).toHaveFocus();
  });

  it("chooses Premium on the Tiers page, and the Result's questions from the page's spot", async () => {
    nav.path = "/tiers";
    fireEvent.click(frame());
    expect(await screen.findByRole("radio", { name: "Premium or payment" })).toBeChecked();
  });

  it("takes the page's Attempt and questions from HelpSpot", async () => {
    nav.path = "/results/a1";
    fireEvent.click(
      frame(<HelpSpot attemptId="4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11" questions={2} />),
    );
    expect(await screen.findByRole("radio", { name: "My Result or Band Score" })).toBeChecked();
    expect(within(screen.getByLabelText(/Which question/)).getAllByRole("option")).toHaveLength(3);
  });
});
