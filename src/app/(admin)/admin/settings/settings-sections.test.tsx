import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { STARTING_SETTINGS } from "@/modules/settings";

import { SettingsSections, type SettingsShown } from "./settings-sections";

type Save = (previous: unknown, data: FormData) => Promise<unknown>;
const actions = vi.hoisted(() => ({
  saveTiers: vi.fn<Save>(),
  savePremium: vi.fn<Save>(),
  saveTrial: vi.fn<Save>(),
}));
vi.mock("./actions", () => actions);

const SHOWN: SettingsShown = {
  ...STARTING_SETTINGS,
  history: [
    {
      what: "Plus: Module Mocks a month",
      from: "15",
      to: "20",
      who: "Bikash Admin",
      at: new Date("2026-12-01T11:20:00Z"),
    },
  ],
};

function show(): void {
  render(
    <ToastProvider>
      <SettingsSections shown={SHOWN} />
    </ToastProvider>,
  );
}

const section = (name: string) =>
  screen.getByRole("button", { name: (shown) => shown.startsWith(name) });
const SLOW = { timeout: 5000 };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the Settings page's sections (prototype: Admin, Settings)", () => {
  it("opens one section at a time, Tiers first", () => {
    show();
    expect(section("Tiers")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Shown name", { selector: "#st-name-1" })).toHaveValue("Plus");
    fireEvent.click(section("Trial"));
    expect(section("Tiers")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Shown name", { selector: "#st-name-1" })).toBeNull();
    expect(screen.getByLabelText("Number of days")).toHaveValue("3");
    fireEvent.click(section("Trial"));
    expect(screen.queryByLabelText("Number of days")).toBeNull();
  });

  it("marks a negative allowance with its reason and sends nothing (story 242)", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Express Mocks", { selector: "#st-express-1" }), {
      target: { value: "-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save the Tiers" }));
    const message = "Express Mocks: give a whole number, 0 or more.";
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(`Not saved. ${message}`);
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.getByLabelText("Express Mocks", { selector: "#st-express-1" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(actions.saveTiers).not.toHaveBeenCalled();
  });

  it("sends the section's value and says it is live now (story 240)", async () => {
    actions.saveTrial.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.click(section("Trial"));
    fireEvent.change(screen.getByLabelText("Number of days"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Tier given"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the Trial" }));
    await waitFor(() => {
      expect(screen.getAllByText("Saved. This is live now.").length).toBeGreaterThan(0);
    }, SLOW);
    expect(actions.saveTrial.mock.lastCall?.[1].get("value")).toBe(
      JSON.stringify({ tierRank: "2", days: "5" }),
    );
  });

  it("shows the server's reason when it refuses, and a short failure otherwise", async () => {
    const problems = { tierRank: "A Trial gives a paid Tier. Choose one of the paid Tiers." };
    actions.saveTrial.mockResolvedValueOnce({ ok: true, data: { ok: false, problems } });
    actions.saveTrial.mockResolvedValueOnce({ ok: true, data: { problem: "not-found" } });
    show();
    fireEvent.click(section("Trial"));
    fireEvent.click(screen.getByRole("button", { name: "Save the Trial" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(problems.tierRank);
    const again = await screen.findByRole("button", { name: "Save the Trial" }, SLOW);
    await waitFor(() => {
      expect(again).toBeEnabled();
    }, SLOW);
    fireEvent.click(again);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Not saved. Something went wrong. Please try again.",
      );
    }, SLOW);
  });

  it("refuses a Trial of no days, and Writing Marking without a Band Score, in place", async () => {
    show();
    fireEvent.click(screen.getByRole("switch", { name: "Estimated Band Score for Max" }));
    fireEvent.click(screen.getByRole("button", { name: "Save the Tiers" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "Include the estimated Band Score for Max, or set Writing Marking to None.",
    );
    fireEvent.click(section("Trial"));
    fireEvent.change(screen.getByLabelText("Number of days"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the Trial" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "A Trial has to last at least 1 day.",
    );
    expect(actions.saveTrial).not.toHaveBeenCalled();
  });

  it("lists the history: what, when, who, from and to (story 241)", () => {
    show();
    fireEvent.click(section("History"));
    const row = screen.getByRole("row", { name: /Plus: Module Mocks a month/ });
    expect(row).toHaveTextContent("Bikash Admin");
    expect(row).toHaveTextContent("15");
    expect(row).toHaveTextContent("20");
  });

  it("names the Premium fields and saves them as typed", async () => {
    actions.savePremium.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.click(section("Premium"));
    fireEvent.change(screen.getByLabelText("Payment instructions"), {
      target: { value: "<b>Pay</b> to Solvix" },
    });
    fireEvent.change(screen.getByLabelText("Default length of a Premium Period"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    await waitFor(() => {
      expect(actions.savePremium).toHaveBeenCalledOnce();
    }, SLOW);
    expect(screen.getByLabelText("Payment instructions")).toHaveValue("<b>Pay</b> to Solvix");
  });
});
