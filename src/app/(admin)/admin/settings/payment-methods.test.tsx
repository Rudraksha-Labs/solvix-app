import { randomUUID } from "node:crypto";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import type { PaymentMethod } from "@/lib/forms/payment-methods";
import { STARTING_SETTINGS } from "@/modules/settings";

import { SettingsSections, type SettingsShown } from "./settings-sections";

// Payment Methods in Settings › Premium (Payment Methods work, ticket 02; stories 1 to 13 and
// 15; prototype: Admin Settings, Payment methods): adding, removing and moving methods, the
// payment app filling in the name, the picture's upload, the character count, and Save refused
// with each reason before anything is sent.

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

const ESEWA: PaymentMethod = {
  id: randomUUID(),
  provider: "esewa",
  name: "eSewa",
  pictureFileId: randomUUID(),
  steps: "Open eSewa and tap Scan.\nScan this QR code.",
};
const KHALTI: PaymentMethod = {
  id: randomUUID(),
  provider: "khalti",
  name: "Khalti",
  pictureFileId: randomUUID(),
  steps: "",
};

function show(methods: readonly PaymentMethod[] = [ESEWA, KHALTI]): void {
  const shown: SettingsShown = {
    ...STARTING_SETTINGS,
    premium: { ...STARTING_SETTINGS.premium, paymentMethods: [...methods] },
    ai: { shown: null, checklistVersion: 1 },
    history: [],
    paymentPictures: { [ESEWA.pictureFileId]: "https://store.test/esewa.png" },
  };
  render(
    <ToastProvider>
      <SettingsSections shown={shown} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: (name) => name.startsWith("Premium") }));
}

const cards = () => screen.getAllByRole("article");
const card = (n: number) => {
  const found = cards()[n - 1];
  if (found === undefined) throw new Error(`no card ${String(n)}`);
  return within(found);
};
const SLOW = { timeout: 5000 };

async function sent(): Promise<Record<string, unknown>> {
  await waitFor(() => {
    expect(actions.savePremium).toHaveBeenCalledOnce();
  }, SLOW);
  const value = actions.savePremium.mock.lastCall?.[1].get("value");
  const parsed: unknown = JSON.parse(typeof value === "string" ? value : "{}");
  return typeof parsed === "object" && parsed !== null ? { ...parsed } : {};
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("Payment Methods in Settings › Premium (ticket 02)", () => {
  it("shows each method as a numbered card, in order, with its fields", () => {
    show();
    expect(cards()).toHaveLength(2);
    expect(card(1).getByLabelText("Payment app")).toHaveValue("esewa");
    expect(card(1).getByLabelText("Name")).toHaveValue("eSewa");
    expect(card(1).getByLabelText("How to pay with it")).toHaveValue(ESEWA.steps);
    expect(card(1).getByRole("img", { name: "Payment picture for eSewa" })).toBeVisible();
    expect(card(1).getByText("Replace the picture")).toBeVisible();
    expect(card(2).getByLabelText("Name")).toHaveValue("Khalti");
    expect(card(1).getByRole("button", { name: "Move eSewa up" })).toBeDisabled();
    expect(card(2).getByRole("button", { name: "Move Khalti down" })).toBeDisabled();
  });

  it("says when there is no method yet", () => {
    show([]);
    expect(screen.getByText(/No payment method yet/)).toBeVisible();
  });

  it("adds a method as Other, and the payment app fills in the name (stories 1 to 4)", () => {
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Add a payment method" }));
    expect(card(1).getByLabelText("Payment app")).toHaveValue("other");
    expect(card(1).getByLabelText("Name")).toHaveValue("");
    expect(card(1).getByText("Upload a picture")).toBeVisible();
    fireEvent.change(card(1).getByLabelText("Payment app"), { target: { value: "fonepay" } });
    expect(card(1).getByLabelText("Name")).toHaveValue("Fonepay");
    fireEvent.change(card(1).getByLabelText("Payment app"), { target: { value: "khalti" } });
    expect(card(1).getByLabelText("Name")).toHaveValue("Khalti");
    fireEvent.change(card(1).getByLabelText("Name"), { target: { value: "NIC Asia (Fonepay)" } });
    fireEvent.change(card(1).getByLabelText("Payment app"), { target: { value: "fonepay" } });
    expect(card(1).getByLabelText("Name")).toHaveValue("NIC Asia (Fonepay)");
  });

  it("turns Add off at five methods (story 13)", () => {
    show([]);
    const add = screen.getByRole("button", { name: "Add a payment method" });
    for (let added = 0; added < 5; added += 1) fireEvent.click(add);
    expect(cards()).toHaveLength(5);
    expect(add).toBeDisabled();
  });

  it("moves a method up and down, and removes one (stories 11 and 12)", () => {
    show();
    fireEvent.click(card(1).getByRole("button", { name: "Move eSewa down" }));
    expect(card(1).getByLabelText("Name")).toHaveValue("Khalti");
    expect(card(2).getByLabelText("Name")).toHaveValue("eSewa");
    fireEvent.click(card(2).getByRole("button", { name: "Move eSewa up" }));
    expect(card(1).getByLabelText("Name")).toHaveValue("eSewa");
    fireEvent.click(card(1).getByRole("button", { name: "Remove eSewa" }));
    expect(cards()).toHaveLength(1);
    expect(card(1).getByLabelText("Name")).toHaveValue("Khalti");
  });

  it("counts the steps' characters, at most 250 (stories 9 and 10)", () => {
    show();
    const steps = card(2).getByLabelText("How to pay with it");
    expect(steps).toHaveAttribute("maxlength", "250");
    fireEvent.change(steps, { target: { value: "Open Khalti.\nScan." } });
    expect(steps).toHaveAccessibleDescription(/18 of 250 characters/);
    expect(card(2).getByLabelText("Name")).toHaveAttribute("maxlength", "40");
  });

  it("uploads a picture and shows it beside the fields (stories 5, 7 and 8)", async () => {
    const fileId = randomUUID();
    const upload = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({ kept: true, fileId, previewUrl: "https://store.test/new.png" }),
      ),
    );
    vi.stubGlobal("fetch", upload);
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Add a payment method" }));
    fireEvent.change(card(1).getByLabelText("Payment app"), { target: { value: "esewa" } });
    const picture = new File([new Uint8Array([1, 2, 3])], "qr.png", { type: "image/png" });
    fireEvent.change(card(1).getByLabelText("Payment picture"), { target: { files: [picture] } });
    expect(
      await card(1).findByRole("img", { name: "Payment picture for eSewa" }, SLOW),
    ).toHaveAttribute("src", "https://store.test/new.png");
    expect(upload).toHaveBeenCalledWith(
      "/api/admin/uploads/payment-pictures",
      expect.objectContaining({ method: "POST", headers: { "content-type": "image/png" } }),
    );
    expect(card(1).getByText("Replace the picture")).toBeVisible();
    actions.savePremium.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    expect((await sent())["paymentMethods"]).toEqual([
      expect.objectContaining({ provider: "esewa", name: "eSewa", pictureFileId: fileId }),
    ]);
  });

  it("says why a picture was refused", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json(
          { kept: false, problem: "Upload a picture: PNG, JPG or WebP." },
          { status: 400 },
        ),
      ),
    );
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Add a payment method" }));
    const page = new File(["<html>"], "qr.png", { type: "image/png" });
    fireEvent.change(card(1).getByLabelText("Payment picture"), { target: { files: [page] } });
    expect(await card(1).findByText("Upload a picture: PNG, JPG or WebP.", {}, SLOW)).toBeVisible();
  });

  it("refuses to save a method with no name, and sends nothing (story 15)", async () => {
    show();
    fireEvent.change(card(1).getByLabelText("Name"), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "Not saved. Write the name Students see.",
    );
    expect(card(1).getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(actions.savePremium).not.toHaveBeenCalled();
  });

  it("refuses to save a method without a payment picture, and sends nothing (story 15)", async () => {
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Add a payment method" }));
    fireEvent.change(card(1).getByLabelText("Payment app"), { target: { value: "esewa" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "Not saved. Upload the payment picture.",
    );
    expect(card(1).getByLabelText("Payment picture")).toHaveAttribute("aria-invalid", "true");
    expect(actions.savePremium).not.toHaveBeenCalled();
  });

  it("sends the methods in their order with the rest of Premium", async () => {
    actions.savePremium.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.click(card(1).getByRole("button", { name: "Move eSewa down" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Premium" }));
    expect((await sent())["paymentMethods"]).toEqual([KHALTI, ESEWA]);
  });
});

describe("See what Students see (ticket 03; story 14)", () => {
  it("opens the Student's pop-up with the unsaved changes", () => {
    show();
    fireEvent.change(card(2).getByLabelText("Name"), { target: { value: "Khalti (Solvix)" } });
    fireEvent.click(screen.getByRole("button", { name: "See what Students see" }));
    const pop = within(screen.getByRole("dialog"));
    expect(pop.getByRole("heading", { name: "Choose how to pay" })).toBeVisible();
    expect(pop.getAllByRole("tab").map((tab) => tab.getAttribute("aria-label"))).toEqual([
      "eSewa",
      "Khalti (Solvix)",
    ]);
    expect(pop.getByRole("img", { name: /Payment picture for eSewa/ })).toHaveAttribute(
      "src",
      "https://store.test/esewa.png",
    );
    expect(actions.savePremium).not.toHaveBeenCalled();
  });

  it("is off while no method has a name", () => {
    show([]);
    expect(screen.getByRole("button", { name: "See what Students see" })).toBeDisabled();
  });
});
