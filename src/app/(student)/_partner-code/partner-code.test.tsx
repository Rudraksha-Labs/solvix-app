import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { ActionResult } from "@/lib/entry/server";

import { PartnerCodeAsk } from "./partner-code-ask";
import { PartnerCodeForm } from "./partner-code-form";
import type { CodeAnswer } from "./words";

// Ticket 13 (stories 3, 4 and 19; decision 120): the Partner Code pop-up and Settings' code box
// in the browser. The pop-up is recorded as shown when it opens; a code is checked here first,
// then by the server; the answer names the Consultancy or says what to do.

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => router }));

const offer = { days: 3, tierName: "Plus" };
const ACCEPTED: ActionResult<CodeAnswer> = {
  ok: true,
  data: { ok: true, consultancy: "Himal Education" },
};
const UNKNOWN: ActionResult<CodeAnswer> = { ok: true, data: { ok: false, reason: "unknown" } };

function sender(answer: ActionResult<CodeAnswer> = ACCEPTED) {
  return vi.fn<(values: { code: string }) => Promise<ActionResult<CodeAnswer>>>(() =>
    Promise.resolve(answer),
  );
}

function shownRecorder() {
  return vi.fn(() => Promise.resolve<ActionResult<unknown>>({ ok: true, data: { ok: true } }));
}

function ask(send = sender(), shown = shownRecorder()) {
  render(<PartnerCodeAsk offer={offer} send={send} shown={shown} />);
  return { send, shown };
}

function typeCode(code: string): void {
  fireEvent.change(screen.getByLabelText("Partner Code"), { target: { value: code } });
}

describe("the Partner Code pop-up (story 3)", () => {
  it("asks once, with the code box, the Trial from Settings, and its two buttons in order", async () => {
    const { shown } = ask();
    const dialog = screen.getByRole("dialog", { name: "Did a Consultancy send you?" });
    expect(dialog).toHaveTextContent("then you get a 3-day Plus Trial");
    const buttons = screen.getAllByRole("button").map((button) => button.textContent);
    expect(buttons.slice(-2)).toEqual(["Skip for now", "Add the code"]);
    await waitFor(() => {
      expect(shown).toHaveBeenCalledTimes(1);
    });
  });

  it("puts the focus in the code box", async () => {
    ask();
    await waitFor(() => {
      expect(screen.getByLabelText("Partner Code")).toHaveFocus();
    });
  });

  it.each([
    ["Skip for now", () => fireEvent.click(screen.getByRole("button", { name: "Skip for now" }))],
    ["the close button", () => fireEvent.click(screen.getByRole("button", { name: "Close" }))],
    ["Escape", () => fireEvent.keyDown(screen.getByLabelText("Partner Code"), { key: "Escape" })],
  ])("closes with %s, sending no code", async (_how, close) => {
    const { send, shown } = ask();
    close();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(send).not.toHaveBeenCalled();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it("asks for the code when none was typed, sending nothing", () => {
    const { send } = ask();
    fireEvent.click(screen.getByRole("button", { name: "Add the code" }));
    expect(screen.getByText("Type the code, or skip for now.")).toBeVisible();
    expect(screen.getByLabelText("Partner Code")).toHaveAttribute("aria-invalid", "true");
    expect(send).not.toHaveBeenCalled();
  });

  it("confirms a known code with the Consultancy's name and when the Trial begins", async () => {
    const { send } = ask();
    typeCode("himal26");
    fireEvent.click(screen.getByRole("button", { name: "Add the code" }));
    expect(await screen.findByText("Code accepted: Himal Education")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "now waits for an Admin to approve it. Your 3-day Plus Trial begins when it is approved.",
    );
    expect(send).toHaveBeenCalledWith({ code: "himal26" });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("reports an unknown code, keeps the box to correct it, and lets the Student skip", async () => {
    ask(sender(UNKNOWN));
    typeCode("NOSUCH1");
    fireEvent.click(screen.getByRole("button", { name: "Add the code" }));
    expect(
      await screen.findByText("We do not know that code. Check it, or skip for now."),
    ).toBeVisible();
    expect(screen.getByLabelText("Partner Code")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeEnabled();
  });

  it("says something went wrong when the code could not be sent", async () => {
    const send = vi.fn(() => Promise.reject(new Error("offline")));
    ask(send);
    typeCode("HIMAL26");
    fireEvent.click(screen.getByRole("button", { name: "Add the code" }));
    expect(await screen.findByText("Something went wrong. Please try again.")).toBeVisible();
  });

  it("shows typed markup as plain text, never as HTML (DS-23)", async () => {
    const odd: ActionResult<CodeAnswer> = {
      ok: true,
      data: { ok: true, consultancy: "<img src=x onerror=alert(1)>" },
    };
    ask(sender(odd));
    typeCode("HIMAL26");
    fireEvent.click(screen.getByRole("button", { name: "Add the code" }));
    expect(await screen.findByText(/Code accepted: <img/)).toBeVisible();
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("Settings' code box (story 19)", () => {
  it("sends the code typed", async () => {
    const send = sender();
    render(<PartnerCodeForm send={send} />);
    typeCode("HIMAL26");
    fireEvent.click(screen.getByRole("button", { name: "Send this code" }));
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalledTimes(1);
    });
    expect(send).toHaveBeenCalledWith({ code: "HIMAL26" });
  });

  it("says to check an unknown code with the Consultancy, and does not redraw the page", async () => {
    router.refresh.mockClear();
    render(<PartnerCodeForm send={sender(UNKNOWN)} />);
    typeCode("NOSUCH1");
    fireEvent.click(screen.getByRole("button", { name: "Send this code" }));
    expect(
      await screen.findByText("We do not know that code. Check it with your Consultancy."),
    ).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("asks for a code when none was typed", () => {
    const send = sender();
    render(<PartnerCodeForm send={send} />);
    fireEvent.click(screen.getByRole("button", { name: "Send this code" }));
    expect(screen.getByText("Type the code your Consultancy gave you.")).toBeVisible();
    expect(send).not.toHaveBeenCalled();
  });
});
