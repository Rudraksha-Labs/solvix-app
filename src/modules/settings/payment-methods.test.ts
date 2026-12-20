import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import { attachFile, fileFacts, storeStream, type FileKind } from "@/modules/files";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  changeSetting,
  paymentPictureAddresses,
  readSetting,
  seedSettings,
  settingsHistory,
  type SettingChangeResult,
} from "./index";
import { settings } from "./tables";

/**
 * Payment Methods in Settings › Premium (ticket 02 of the Payment Methods work; stories 1 to 13
 * and 15 to 18): their limits, a value stored before them, the pictures attached on a save and
 * released when no method uses them, and a line in the history for each change. Through the
 * module's interface, against a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const admin = { id: randomUUID(), name: "Bikash Admin" };
const at = new Date("2026-12-20T09:00:00Z");

let store: FakeStorage;
beforeEach(() => {
  store = fakeStorage();
});

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

/** A kept file of a kind, as an Admin's upload leaves it: stored and not yet attached. */
async function keptFile(kind: FileKind = "image"): Promise<string> {
  const base = sharp({ create: { width: 6, height: 8, channels: 3, background: "#43d1a8" } });
  const bytes = new Uint8Array(await base.png().toBuffer());
  const role = kind === "image" ? "admin" : "student";
  const kept = await storeStream(database().db, store.storage, {
    uploader: { userId: admin.id, role },
    kind,
    stream: once(bytes),
    at,
  });
  if (!kept.ok) throw new Error("the picture was not kept");
  return kept.file.id;
}

type Method = {
  id: string;
  provider: string;
  name: string;
  pictureFileId: string;
  steps: string;
};

function method(pictureFileId: string, extra: Partial<Method> = {}): Method {
  return {
    id: randomUUID(),
    provider: "esewa",
    name: "eSewa",
    pictureFileId,
    steps: "Open eSewa and tap Scan.\nScan this QR code.",
    ...extra,
  };
}

const premium = (paymentMethods: unknown) => ({
  paymentInstructions: "Pay with one of our QR codes.",
  priceLine: "Pay: {prices}.",
  paymentMethods,
  defaultPeriodMonths: 1,
});

function save(paymentMethods: unknown): Promise<SettingChangeResult> {
  return changeSetting(
    database().db,
    { key: "premium", value: premium(paymentMethods), admin, at },
    store.storage,
  );
}

function refusedWith(result: SettingChangeResult): Record<string, string> {
  if (result.ok) throw new Error("expected the change to be refused");
  return { ...result.problems };
}

describe("Payment Methods in the Premium Setting (stories 1 to 13)", () => {
  it("reads an empty list from a value stored before Payment Methods existed", async () => {
    const { db } = database();
    await seedSettings(db);
    await db
      .update(settings)
      .set({ value: { paymentInstructions: "Pay at the shop.", defaultPeriodMonths: 2 } })
      .where(eq(settings.key, "premium"));
    expect((await readSetting(db, "premium")).paymentMethods).toEqual([]);
  });

  it("keeps the methods in the order the Admin set, with their names and steps trimmed", async () => {
    const [first, second] = [await keptFile(), await keptFile()];
    const methods = [
      method(first, { provider: "fonepay", name: "  NIC Asia (Fonepay) ", steps: " One.\nTwo. " }),
      method(second, { provider: "bank", name: "Bank transfer", steps: "" }),
    ];
    expect((await save(methods)).ok).toBe(true);
    expect((await readSetting(database().db, "premium")).paymentMethods).toEqual([
      { ...methods[0], name: "NIC Asia (Fonepay)", steps: "One.\nTwo." },
      methods[1],
    ]);
  });

  it("takes five methods and refuses a sixth, with the reason", async () => {
    const five = await Promise.all([1, 2, 3, 4, 5].map(async () => method(await keptFile())));
    expect((await save(five)).ok).toBe(true);
    const six = [...five, method(await keptFile())];
    expect(refusedWith(await save(six))).toEqual({
      paymentMethods: "Add at most 5 payment methods.",
    });
  });

  it.each([
    ["no name", { name: "  " }, "name", "Write the name Students see."],
    ["a name of 41 characters", { name: "x".repeat(41) }, "name", "Use at most 40 characters."],
    ["a name on two lines", { name: "eSewa\nKhalti" }, "name", "Write the name on one line."],
    ["steps of 251 characters", { steps: "x".repeat(251) }, "steps", "Use at most 250 characters."],
    ["steps with a control character", { steps: "Scan\u0007" }, "steps", "Use plain text."],
    ["no payment picture", { pictureFileId: "" }, "pictureFileId", "Upload the payment picture."],
    ["a payment app not offered", { provider: "paypal" }, "provider", "Choose a payment app."],
    ["an id that is not one", { id: "1" }, "id", "Add the payment method again."],
  ])("refuses %s, with the reason", async (_case, change, field, message) => {
    const result = await save([method(await keptFile(), change)]);
    expect(refusedWith(result)).toEqual({ [`paymentMethods.0.${field}`]: message });
  });

  it("takes a name of 40 characters and steps of 250", async () => {
    const result = await save([
      method(await keptFile(), { name: "x".repeat(40), steps: "y".repeat(250) }),
    ]);
    expect(result.ok).toBe(true);
  });

  it("refuses an unknown field and two methods with one id", async () => {
    const picture = await keptFile();
    const extra = { ...method(picture), qr: "data:image/png;base64,AAAA" };
    expect(refusedWith(await save([extra]))).toEqual({
      "paymentMethods.0": 'Unrecognized key: "qr"',
    });
    const twice = method(picture);
    expect(refusedWith(await save([twice, { ...twice }]))).toEqual({
      "paymentMethods.1.id": "Add the payment method again.",
    });
  });

  it("keeps hostile names and steps as plain data", async () => {
    for (const text of HOSTILE_STRINGS) {
      const plain = text.replace(/\p{Cc}/gu, "").trim();
      const name = plain.slice(0, 40).trim() || "x";
      const steps = plain.slice(0, 250);
      expect((await save([method(await keptFile(), { name, steps })])).ok).toBe(true);
      const [kept] = (await readSetting(database().db, "premium")).paymentMethods;
      expect(kept).toMatchObject({ name: name.trim(), steps: steps.trim() });
    }
  });
});

describe("the payment pictures (stories 5, 8, 15 and 18)", () => {
  it("attaches a new picture when the Premium Setting is saved", async () => {
    const picture = await keptFile();
    expect(await fileFacts(database().db, picture)).toMatchObject({ attached: false });
    expect((await save([method(picture)])).ok).toBe(true);
    expect(await fileFacts(database().db, picture)).toMatchObject({ attached: true });
  });

  it.each<[string, () => Promise<string>]>([
    ["a file that does not exist", () => Promise.resolve(randomUUID())],
    ["a file that is not a picture of a payment", () => keptFile("screenshot")],
  ])("refuses %s, and attaches nothing", async (_case, picture) => {
    const good = await keptFile();
    const result = await save([method(good), method(await picture())]);
    expect(refusedWith(result)).toEqual({
      "paymentMethods.1.pictureFileId": "Upload the payment picture again.",
    });
    expect(await fileFacts(database().db, good)).toMatchObject({ attached: false });
  });

  it("refuses a picture something else already uses", async () => {
    const used = await keptFile();
    await save([method(used)]);
    await save([]);
    const elsewhere = await keptFile();
    const { db } = database();
    await attachFile(db, elsewhere, at);
    expect(refusedWith(await save([method(elsewhere)]))).toEqual({
      "paymentMethods.0.pictureFileId": "Upload the payment picture again.",
    });
  });

  it("keeps a picture a method still uses when the method changes", async () => {
    const picture = await keptFile();
    const kept = method(picture);
    await save([kept]);
    expect((await save([{ ...kept, name: "eSewa (Solvix)" }])).ok).toBe(true);
    expect(await fileFacts(database().db, picture)).toMatchObject({ attached: true });
  });

  it("deletes a replaced picture and a removed method's picture after the save", async () => {
    const [old, other, fresh] = [await keptFile(), await keptFile(), await keptFile()];
    const first = method(old);
    await save([first, method(other, { provider: "khalti", name: "Khalti" })]);
    const keysBefore = store.keys().length;
    expect((await save([{ ...first, pictureFileId: fresh }])).ok).toBe(true);
    expect(await fileFacts(database().db, old)).toBeNull();
    expect(await fileFacts(database().db, other)).toBeNull();
    expect(await fileFacts(database().db, fresh)).toMatchObject({ attached: true });
    expect(store.keys()).toHaveLength(keysBefore - 2);
  });

  it("keeps every picture after a refused save", async () => {
    const picture = await keptFile();
    const kept = method(picture);
    await save([kept]);
    expect((await save([{ ...kept, name: "" }])).ok).toBe(false);
    expect(await fileFacts(database().db, picture)).toMatchObject({ attached: true });
  });
});

describe("the Settings History of Payment Methods (story 17)", () => {
  async function linesAfter(change: () => Promise<unknown>) {
    const before = (await settingsHistory(database().db)).length;
    await change();
    const history = await settingsHistory(database().db);
    return history.slice(0, history.length - before).map(({ what, from, to }) => ({
      what,
      from,
      to,
    }));
  }

  it("says a method was added and removed", async () => {
    await save([]);
    const kept = method(await keptFile(), { provider: "khalti", name: "Khalti" });
    expect(await linesAfter(() => save([kept]))).toEqual([
      { what: "Payment method added", from: "none", to: "Khalti" },
    ]);
    expect(await linesAfter(() => save([]))).toEqual([
      { what: "Payment method removed", from: "Khalti", to: "none" },
    ]);
  });

  it("says a method was renamed, given another payment app, a new picture or new steps", async () => {
    const kept = method(await keptFile());
    await save([kept]);
    const changed = {
      ...kept,
      provider: "fonepay",
      name: "NIC Asia (Fonepay)",
      pictureFileId: await keptFile(),
      steps: "Scan it.",
    };
    expect(await linesAfter(() => save([changed]))).toEqual(
      expect.arrayContaining([
        { what: "eSewa: name", from: "eSewa", to: "NIC Asia (Fonepay)" },
        { what: "NIC Asia (Fonepay): payment app", from: "eSewa", to: "Fonepay" },
        {
          what: "NIC Asia (Fonepay): payment picture",
          from: "The earlier picture",
          to: "New picture",
        },
        { what: "NIC Asia (Fonepay): steps", from: "The earlier steps", to: "New steps" },
      ]),
    );
    const emptied = { ...changed, steps: "" };
    expect(await linesAfter(() => save([emptied]))).toEqual([
      { what: "NIC Asia (Fonepay): steps", from: "The earlier steps", to: "empty" },
    ]);
  });

  it("says a method was moved, and not when another is only removed", async () => {
    const [a, b, c] = [
      method(await keptFile(), { name: "eSewa" }),
      method(await keptFile(), { provider: "khalti", name: "Khalti" }),
      method(await keptFile(), { provider: "fonepay", name: "Fonepay" }),
    ];
    await save([a, b, c]);
    const moved = await linesAfter(() => save([b, a, c]));
    expect(moved).toHaveLength(2);
    expect(moved).toEqual(
      expect.arrayContaining([
        { what: "Khalti: place", from: "2", to: "1" },
        { what: "eSewa: place", from: "1", to: "2" },
      ]),
    );
    expect(await linesAfter(() => save([a, c]))).toEqual([
      { what: "Payment method removed", from: "Khalti", to: "none" },
    ]);
  });
});

describe("reading the payment pictures (ticket 03; spec, the Settings check)", () => {
  it("gives an address for an hour only for a picture the current Setting names", async () => {
    const [named, other] = [await keptFile(), await keptFile()];
    await save([method(named)]);
    const addresses = await paymentPictureAddresses(database().db, store.storage, {
      at,
      seconds: 3600,
    });
    expect([...addresses.keys()]).toEqual([named]);
    expect(new URL(addresses.get(named) ?? "x:").searchParams.get("expires")).toBe("3600");
    expect(addresses.has(other)).toBe(false);
  });

  it("gives no address for a picture lost from the Setting's record", async () => {
    const picture = await keptFile();
    await save([method(picture)]);
    await save([]);
    const addresses = await paymentPictureAddresses(database().db, store.storage, {
      at,
      seconds: 3600,
    });
    expect(addresses.size).toBe(0);
  });
});
