import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { bandTablesSetting } from "@/lib/forms/band-tables";
import { STARTING_SETTINGS } from "@/modules/settings";

import { SettingsSections, type SettingsShown } from "./settings-sections";

type Save = (previous: unknown, data: FormData) => Promise<unknown>;
const actions = vi.hoisted(() => ({
  saveTiers: vi.fn<Save>(),
  savePremium: vi.fn<Save>(),
  saveTrial: vi.fn<Save>(),
  saveBandTables: vi.fn<Save>(),
  saveAiProvider: vi.fn<Save>(),
  testAiConnection: vi.fn<Save>(),
}));
vi.mock("./actions", () => actions);

const SHOWN: SettingsShown = {
  ...STARTING_SETTINGS,
  ai: { shown: null, checklistVersion: 1 },
  paymentPictures: {},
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

function showWith(shown: SettingsShown): void {
  render(
    <ToastProvider>
      <SettingsSections shown={shown} />
    </ToastProvider>,
  );
}

function show(): void {
  showWith(SHOWN);
}

/** Tiers with names and prices of their own, so the price line is seen to follow them. */
const PRICED: SettingsShown = {
  ...SHOWN,
  tiers: [
    STARTING_SETTINGS.tiers[0],
    { ...STARTING_SETTINGS.tiers[1], name: "Silver", price: 1500 },
    { ...STARTING_SETTINGS.tiers[2], name: "Gold", price: 2500 },
  ],
};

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

  it("shows the short message's character count and where prices are set (story 20)", () => {
    show();
    fireEvent.click(section("Premium"));
    const message = screen.getByLabelText("Payment instructions");
    fireEvent.change(message, { target: { value: "Pay with a QR code." } });
    expect(message).toHaveAccessibleDescription(/19 of 2000 characters/);
    expect(message).toHaveAccessibleDescription(/Prices are set for each Tier, under Tiers/);
  });

  it("shows the finished price line as the Admin types, from the Tiers (stories 21 to 24)", () => {
    showWith(PRICED);
    fireEvent.click(section("Premium"));
    const line = screen.getByLabelText("Price line");
    expect(line).toHaveValue("Pay the price of the Tier you choose: {prices}.");
    expect(line).toHaveAccessibleDescription(/Write \{prices\} where the prices go/);
    const seen = () => screen.getByText("Students see:").parentElement;
    expect(seen()).toHaveTextContent(
      "Students see: Pay the price of the Tier you choose: Silver Rs 1,500 a month, Gold Rs 2,500 a month.",
    );
    fireEvent.change(screen.getByLabelText("Default length of a Premium Period"), {
      target: { value: "3" },
    });
    fireEvent.change(line, { target: { value: "Prices: {prices}" } });
    expect(seen()).toHaveTextContent(
      "Students see: Prices: Silver Rs 1,500 for 3 months, Gold Rs 2,500 for 3 months",
    );
    fireEvent.change(line, { target: { value: "  " } });
    expect(seen()).toHaveTextContent("Students see: No price line");
  });

  it("refuses a price line over 160 characters with the reason, and sends nothing", async () => {
    show();
    fireEvent.click(section("Premium"));
    fireEvent.change(screen.getByLabelText("Price line"), { target: { value: "x".repeat(161) } });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "Not saved. Use at most 160 characters.",
    );
    expect(screen.getByLabelText("Price line")).toHaveAttribute("aria-invalid", "true");
    expect(actions.savePremium).not.toHaveBeenCalled();
  });

  it("sends the price line with the rest of Premium", async () => {
    actions.savePremium.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.click(section("Premium"));
    fireEvent.change(screen.getByLabelText("Price line"), { target: { value: "Pay {prices}." } });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    await waitFor(() => {
      expect(actions.savePremium).toHaveBeenCalledOnce();
    }, SLOW);
    const sent = actions.savePremium.mock.lastCall?.[1].get("value");
    expect(JSON.parse(typeof sent === "string" ? sent : "{}")).toEqual({
      paymentInstructions: "",
      priceLine: "Pay {prices}.",
      paymentMethods: [],
      defaultPeriodMonths: "1",
    });
  });

  it("shows each band table's rows, the range each covers, and saves a change (story 243)", async () => {
    actions.saveBandTables.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.click(section("Band tables"));
    const reading = screen.getByRole("table", { name: "Reading band table" });
    expect(reading).toHaveTextContent("39 to 40 correct");
    expect(screen.getByRole("table", { name: "Listening band table" })).toBeInTheDocument();
    const seven = screen.getByLabelText("Reading: fewest correct answers for 7.0");
    expect(seven).toHaveValue("30");
    fireEvent.change(seven, { target: { value: "31" } });
    expect(reading).toHaveTextContent("31 to 32 correct");
    fireEvent.click(screen.getByRole("button", { name: "Save the band tables" }));
    await waitFor(() => {
      expect(actions.saveBandTables).toHaveBeenCalledOnce();
    }, SLOW);
    const sent = actions.saveBandTables.mock.lastCall?.[1].get("value");
    const value = bandTablesSetting.parse(JSON.parse(typeof sent === "string" ? sent : "{}"));
    expect(value.reading).toContainEqual({ from: 31, band: 7 });
  });

  it("refuses bands that do not rise with the score, in place, and sends nothing", async () => {
    show();
    fireEvent.click(section("Band tables"));
    const [, second] = screen.getAllByLabelText("Listening: Band Score of this row");
    if (second === undefined) throw new Error("no second row");
    fireEvent.change(second, { target: { value: "9.0" } });
    fireEvent.change(screen.getByLabelText("Reading: fewest correct answers for 9.0"), {
      target: { value: "forty" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save the band tables" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent("Not saved.");
    expect(
      screen.getByLabelText("Reading: fewest correct answers for 9.0"),
    ).toHaveAccessibleDescription("Give the correct answers as a whole number from 1 to 40.");
    expect(screen.getAllByText(/Bands rise with the score/).length).toBeGreaterThan(0);
    expect(actions.saveBandTables).not.toHaveBeenCalled();
  });
});
