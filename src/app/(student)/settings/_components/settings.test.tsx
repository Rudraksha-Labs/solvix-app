import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

import type { ActionResult } from "@/lib/entry/server";
import { GOAL_BANDS } from "@/lib/forms/student-settings";

import { GoalForm, LogOutOthers, NameForm, PasswordForm } from "./forms";
import { SettingsCard } from "./settings-card";
import { SettingsShell } from "./settings-shell";
import { AnimationsSwitch, NewTestsSwitch } from "./switches";
import { outcomeOf, tierEndWords, WRONG_PASSWORD } from "./words";

// Ticket 12: the Student's Settings page in the browser. One section at a time, each saving on
// its own with a small "Saved" sign; a form is checked here first, so nothing wrong is sent.

const where = vi.hoisted(() => ({ path: "/settings" }));
vi.mock("next/navigation", () => ({ usePathname: () => where.path }));
vi.mock("../../../(auth)/actions", () => ({ logOut: vi.fn() }));

type Answer = ActionResult<
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; retryAfterSeconds?: number }
>;

const SAVED: Answer = { ok: true, data: { ok: true } };

function action(
  answer: Answer = SAVED,
): ReturnType<typeof vi.fn<(values: unknown) => Promise<Answer>>> {
  return vi.fn<(values: unknown) => Promise<Answer>>(() => Promise.resolve(answer));
}

function inCard(children: ReactNode): ReactNode {
  return (
    <SettingsCard id="test" title="Test">
      {children}
    </SettingsCard>
  );
}

function stubWidth(phone: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("max-width") ? phone : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  stubWidth(false);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T06:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-motion");
});

describe("one section at a time (story 277, decision 139)", () => {
  it("shows the list at /settings, with Profile chosen for a computer", () => {
    where.path = "/settings";
    const { container } = render(<SettingsShell>section</SettingsShell>);
    const menu = screen.getByRole("navigation", { name: "Settings sections" });
    const links = within(menu).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Profile",
      "Password",
      "Goal",
      "Consultancy",
      "Tier",
      "Appearance",
      "Emails",
      "Account",
    ]);
    expect(links[0]).toHaveAttribute("href", "/settings/profile");
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(container.querySelector("[data-open]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
  });

  it("opens the section its address names, with a way back on a phone", () => {
    where.path = "/settings/goal";
    const { container } = render(<SettingsShell>section</SettingsShell>);
    expect(container.querySelector("[data-open]")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Goal" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Profile" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Back to Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("gives the section's heading the focus on a phone", () => {
    stubWidth(true);
    render(inCard(<p>body</p>));
    expect(screen.getByRole("heading", { level: 2, name: "Test" })).toHaveFocus();
  });
});

describe("the name (story 16)", () => {
  it("is checked here first: an empty name is marked and nothing is sent", () => {
    const save = action();
    render(inCard(<NameForm name="Sita Gurung" save={save} />));
    const field = screen.getByLabelText("Your name");
    fireEvent.change(field, { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save my name" }));
    expect(screen.getByText("Type your name.")).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(save).not.toHaveBeenCalled();
  });

  it("saves and says so in the section's sign", async () => {
    const save = action();
    render(inCard(<NameForm name="Sita Gurung" save={save} />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Sita Rai" } });
    fireEvent.click(screen.getByRole("button", { name: "Save my name" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Saved");
    });
    expect(save).toHaveBeenCalledWith({ name: "Sita Rai" });
  });

  it("says what went wrong when the server refuses", async () => {
    render(
      inCard(
        <NameForm
          name="Sita"
          save={action({ ok: true, data: { ok: false, reason: "invalid" } })}
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save my name" }));
    expect(
      await screen.findByText("Not saved. Check what you typed and try again."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });
});

describe("the password (story 17)", () => {
  function fill(current: string, next: string): void {
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
    fireEvent.click(screen.getByRole("button", { name: "Change my password" }));
  }

  it("refuses a short new password here, sending nothing", () => {
    const change = action();
    render(inCard(<PasswordForm change={change} />));
    fill("old-password-1", "short");
    expect(screen.getByText("Use at least 10 characters.")).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });

  it("changes it, says so and empties the fields", async () => {
    const change = action();
    render(inCard(<PasswordForm change={change} />));
    fill("old-password-1", "new-password-1");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Password changed");
    });
    expect(change).toHaveBeenCalledWith({
      currentPassword: "old-password-1",
      newPassword: "new-password-1",
    });
    expect(screen.getByLabelText("Current password")).toHaveValue("");
  });

  it("marks a wrong current password on its field", async () => {
    render(
      inCard(<PasswordForm change={action({ ok: true, data: { ok: false, reason: "wrong" } })} />),
    );
    fill("not-mine-123", "new-password-1");
    expect(await screen.findByText(WRONG_PASSWORD)).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute("aria-invalid", "true");
  });

  it("says how long to wait after too many tries", async () => {
    const slow: Answer = {
      ok: true,
      data: { ok: false, reason: "slow-down", retryAfterSeconds: 900 },
    };
    render(inCard(<PasswordForm change={action(slow)} />));
    fill("not-mine-123", "new-password-1");
    expect(
      await screen.findByText("Too many tries. Please wait 15 minutes, then try again."),
    ).toBeInTheDocument();
  });

  it("logs out of the other devices", async () => {
    const logOut = vi.fn(() =>
      Promise.resolve({ ok: true as const, data: { ok: true as const, loggedOut: 1 } }),
    );
    render(inCard(<LogOutOthers logOut={logOut} />));
    fireEvent.click(screen.getByRole("button", { name: "Log out of other devices" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Other devices logged out");
    });
  });
});

describe("the Goal (story 18)", () => {
  function goalForm(save = action()): ReturnType<typeof action> {
    render(
      inCard(
        <GoalForm
          goal={{ targetBand: "6.5", examDate: "" }}
          bands={GOAL_BANDS}
          firstDay="2026-12-04"
          save={save}
        />,
      ),
    );
    return save;
  }

  it("offers the half bands and a date from tomorrow", () => {
    goalForm();
    expect(screen.getByLabelText("Target Band Score")).toHaveValue("6.5");
    expect(screen.getByRole("option", { name: "9.0" })).toBeInTheDocument();
    expect(screen.getByLabelText("Exam date")).toHaveAttribute("min", "2026-12-04");
  });

  it("refuses a past date here, sending nothing", () => {
    const save = goalForm();
    fireEvent.change(screen.getByLabelText("Exam date"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save my goal" }));
    expect(screen.getByText("Choose a date after today.")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("saves the band and the date", async () => {
    const save = goalForm();
    fireEvent.change(screen.getByLabelText("Target Band Score"), { target: { value: "7.5" } });
    fireEvent.change(screen.getByLabelText("Exam date"), { target: { value: "2027-01-24" } });
    fireEvent.click(screen.getByRole("button", { name: "Save my goal" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Saved");
    });
    expect(save).toHaveBeenCalledWith({ targetBand: "7.5", examDate: "2027-01-24" });
  });
});

describe("the switches (stories 22 and 23)", () => {
  it("turns movement off on the page at once, and keeps it", async () => {
    const save = action();
    render(inCard(<AnimationsSwitch on save={save} />));
    fireEvent.click(screen.getByRole("switch", { name: "Animations" }));
    expect(document.documentElement).toHaveAttribute("data-motion", "off");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Saved");
    });
    expect(save).toHaveBeenCalledWith({ animations: false });
  });

  it("puts the switch back when the save is refused", async () => {
    render(
      inCard(
        <AnimationsSwitch
          on
          save={action({ ok: true, data: { ok: false, reason: "not-found" } })}
        />,
      ),
    );
    const control = screen.getByRole("switch", { name: "Animations" });
    fireEvent.click(control);
    await waitFor(() => {
      expect(control).toBeChecked();
    });
    expect(document.documentElement).not.toHaveAttribute("data-motion");
    expect(screen.getByText("Not saved. Please log in again, then try again.")).toBeInTheDocument();
  });

  it("turns the new Tests email on", async () => {
    const save = action();
    render(inCard(<NewTestsSwitch on={false} save={save} />));
    const control = screen.getByRole("switch", { name: "New Tests" });
    expect(control).not.toBeChecked();
    fireEvent.click(control);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Saved");
    });
    expect(control).toBeChecked();
    expect(save).toHaveBeenCalledWith({ newTests: true });
  });

  it("puts the email switch back when the network fails", async () => {
    const save = vi.fn(() => Promise.reject(new Error("offline")));
    render(inCard(<NewTestsSwitch on={false} save={save} />));
    const control = screen.getByRole("switch", { name: "New Tests" });
    fireEvent.click(control);
    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
    expect(control).not.toBeChecked();
  });
});

describe("the Saved sign", () => {
  it("goes after a few seconds", async () => {
    vi.useFakeTimers();
    render(inCard(<NewTestsSwitch on={false} save={action()} />));
    fireEvent.click(screen.getByRole("switch", { name: "New Tests" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(screen.getByRole("status")).toHaveTextContent("");
  });
});

describe("what a refusal says", () => {
  it.each([
    [
      { ok: false, error: { code: "forbidden", message: "x" } },
      "Not saved. Please log in again, then try again.",
    ],
    [
      { ok: false, error: { code: "invalid_input", message: "x" } },
      "Not saved. Check what you typed and try again.",
    ],
    [
      { ok: true, data: { ok: false, reason: "log-in" } },
      "Not saved. Please log in again, then try again.",
    ],
    [{ ok: true, data: { ok: false, reason: "other" } }, "Something went wrong. Please try again."],
  ] as const)("%j", (answer, words) => {
    expect(outcomeOf(answer)).toEqual({ saved: false, problem: words });
  });
});

describe("what Settings › Tier says runs now (ticket 14)", () => {
  const endsAt = new Date("2027-01-11T18:15:00Z");

  it("names the Premium Period's end, the Trial's end, or nothing", () => {
    expect(tierEndWords({ trial: false, endsAt })).toEqual({
      what: "Your Premium Period ends on",
      date: "12 Jan 2027",
    });
    expect(tierEndWords({ trial: true, endsAt })).toEqual({
      what: "Your Trial ends on",
      date: "12 Jan 2027",
    });
    expect(tierEndWords({ trial: false, endsAt: null })).toBeNull();
  });
});
