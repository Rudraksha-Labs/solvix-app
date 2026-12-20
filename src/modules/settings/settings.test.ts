import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import type { BandRow } from "@/lib/forms/band-tables";
import type { TiersDraft } from "@/lib/forms/settings";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  changeSetting,
  readSetting,
  seedSettings,
  settingsHistory,
  STARTING_SETTINGS,
  type SettingChangeResult,
} from "./index";
import { settings } from "./tables";

const database = freshTestDatabase();
const admin = { id: randomUUID(), name: "Bikash Admin" };
const at = new Date("2026-12-03T09:00:00Z");
const PRICE_LINE = "Pay the price of the Tier you choose: {prices}.";

/** The starting Tiers with one Tier changed. */
function tiersWith(rank: 0 | 1 | 2, change: Record<string, unknown>): TiersDraft {
  const tiers = structuredClone(STARTING_SETTINGS.tiers);
  const changed = { ...tiers[rank], ...change };
  return [
    rank === 0 ? changed : tiers[0],
    rank === 1 ? changed : tiers[1],
    rank === 2 ? changed : tiers[2],
  ];
}

function refusedWith(result: SettingChangeResult): Record<string, string> {
  if (result.ok) throw new Error("expected a refusal");
  return result.problems;
}

describe("the starting values (TRD 5.3; decision 114)", () => {
  it("are the TRD's: Basic, Plus and Max with their allowances, Result features and the Trial", () => {
    const [basic, plus, max] = STARTING_SETTINGS.tiers;
    expect([basic.name, plus.name, max.name]).toEqual(["Basic", "Plus", "Max"]);
    expect([basic.allowance, plus.allowance, max.allowance]).toEqual([
      { express: 8, module: 0, full: 0 },
      { express: 40, module: 20, full: 5 },
      { express: 60, module: 30, full: 10 },
    ]);
    expect([basic.result, plus.result, max.result]).toEqual([
      { bandScore: false, explanations: false, writingMarking: "none" },
      { bandScore: true, explanations: false, writingMarking: "bands" },
      { bandScore: true, explanations: true, writingMarking: "detailed" },
    ]);
    expect([basic.price, plus.price, max.price]).toEqual([null, null, null]);
    expect(STARTING_SETTINGS.premium).toEqual({
      paymentInstructions: "",
      priceLine: "Pay the price of the Tier you choose: {prices}.",
      paymentMethods: [],
      defaultPeriodMonths: 1,
    });
    expect(STARTING_SETTINGS.trial).toEqual({ tierRank: 1, days: 3 });
  });

  it("are seeded once and never overwritten by a later deploy", async () => {
    const { db } = database();
    expect(await seedSettings(db)).toEqual([
      "tiers",
      "premium",
      "trial",
      "bandTables",
      "aiProvider",
    ]);
    const changed = await changeSetting(db, {
      key: "trial",
      value: { tierRank: 2, days: 5 },
      admin,
      at,
    });
    expect(changed.ok).toBe(true);
    expect(await seedSettings(db)).toEqual([]);
    expect(await readSetting(db, "trial")).toEqual({ tierRank: 2, days: 5 });
  });
});

describe("changing a Setting (stories 234 to 242)", () => {
  it("is seen by the very next read, with no restart (story 240)", async () => {
    const { db } = database();
    const value = tiersWith(1, { allowance: { express: 41, module: 21, full: 6 } });
    expect(await changeSetting(db, { key: "tiers", value, admin, at })).toEqual({
      ok: true,
      changes: 3,
    });
    expect((await readSetting(db, "tiers"))[1].allowance).toEqual({
      express: 41,
      module: 21,
      full: 6,
    });
  });

  it("takes numbers as typed in a form, and trims names", async () => {
    const { db } = database();
    const value = tiersWith(2, {
      name: "  Max Pro ",
      price: "2,500",
      allowance: { express: "60", module: " 31", full: "10" },
    });
    expect((await changeSetting(db, { key: "tiers", value, admin, at })).ok).toBe(true);
    const max = (await readSetting(db, "tiers"))[2];
    expect([max.name, max.price, max.allowance.module]).toEqual(["Max Pro", 2500, 31]);
  });

  it("records each change with who, when, the old and the new value, newest first (story 241)", async () => {
    const { db } = database();
    const when = new Date("2026-12-03T10:00:00Z");
    await changeSetting(db, {
      key: "premium",
      value: {
        paymentInstructions: "Pay by bank transfer to Solvix.",
        priceLine: PRICE_LINE,
        paymentMethods: [],
        defaultPeriodMonths: 3,
      },
      admin,
      at: when,
    });
    const history = await settingsHistory(db);
    expect(history.slice(0, 2)).toEqual([
      {
        what: "Default Premium Period",
        from: "1 month",
        to: "3 months",
        ...{ who: admin.name, at: when },
      },
      {
        what: "Payment instructions",
        from: "empty",
        to: "New text",
        ...{ who: admin.name, at: when },
      },
    ]);
  });

  it("names Tier changes by the Tier, and a Trial's Tier by its name", async () => {
    const { db } = database();
    const value = tiersWith(0, { name: "Free", result: { ...STARTING_SETTINGS.tiers[0].result } });
    await changeSetting(db, { key: "tiers", value, admin, at });
    await changeSetting(db, { key: "trial", value: { tierRank: 1, days: 4 }, admin, at });
    const lines = (await settingsHistory(db)).map(
      ({ what, from, to }) => `${what}: ${from} → ${to}`,
    );
    expect(lines).toEqual(
      expect.arrayContaining([
        "Basic: shown name: Basic → Free",
        "Trial: Tier given: Max → Plus",
        "Trial: number of days: 5 → 4",
      ]),
    );
  });

  it("records nothing when nothing changed", async () => {
    const { db } = database();
    const before = (await settingsHistory(db)).length;
    const value = await readSetting(db, "trial");
    expect(await changeSetting(db, { key: "trial", value, admin, at })).toEqual({
      ok: true,
      changes: 0,
    });
    expect(await settingsHistory(db)).toHaveLength(before);
  });

  it("keeps hostile text as plain data", async () => {
    const { db } = database();
    for (const text of HOSTILE_STRINGS) {
      const paymentInstructions = text.replace(/\p{Cc}/gu, "");
      const value = {
        paymentInstructions,
        priceLine: PRICE_LINE,
        paymentMethods: [],
        defaultPeriodMonths: 1,
      };
      expect((await changeSetting(db, { key: "premium", value, admin, at })).ok).toBe(true);
      expect((await readSetting(db, "premium")).paymentInstructions).toBe(
        paymentInstructions.trim(),
      );
    }
  });
});

describe("a Setting that makes no sense is refused with a reason (story 242)", () => {
  it.each([
    [
      "a negative allowance",
      tiersWith(1, { allowance: { express: -1, module: 20, full: 5 } }),
      "1.allowance.express",
      "Express Mocks: give a whole number, 0 or more.",
    ],
    [
      "an allowance that is not whole",
      tiersWith(2, { allowance: { express: 60, module: "2.5", full: 10 } }),
      "2.allowance.module",
      "Module Mocks: give a whole number, 0 or more.",
    ],
    [
      "an empty allowance (nothing is unlimited)",
      tiersWith(2, { allowance: { express: 60, module: 30, full: "" } }),
      "2.allowance.full",
      "Full Mocks: give a whole number, 0 or more.",
    ],
    ["an empty Tier name", tiersWith(0, { name: "   " }), "0.name", "A Tier needs a name."],
    [
      "two Tiers with one name",
      tiersWith(2, { name: "plus" }),
      "2.name",
      "Two Tiers cannot share a name.",
    ],
    [
      "a name with markup",
      tiersWith(1, { name: "<b>Plus</b>" }),
      "1.name",
      "Use letters, numbers and spaces, without < or >.",
    ],
    [
      "a price on the free Tier",
      tiersWith(0, { price: 100 }),
      "0.price",
      "Basic is the free Tier and has no price. Leave it empty.",
    ],
    [
      "a price that is not a number",
      tiersWith(1, { price: "Rs. lots" }),
      "1.price",
      "Write the price in rupees as a whole number, like 1500, or leave it empty.",
    ],
    [
      "Writing Marking without a Band Score",
      tiersWith(2, {
        result: { bandScore: false, explanations: true, writingMarking: "detailed" },
      }),
      "2.result.writingMarking",
      "Writing Marking gives Band Scores. Include the estimated Band Score for Max, or set Writing Marking to None.",
    ],
  ])("refuses %s", async (_case, value, path, message) => {
    const { db } = database();
    const before = await readSetting(db, "tiers");
    const result = await changeSetting(db, { key: "tiers", value, admin, at });
    expect(refusedWith(result)[path]).toBe(message);
    expect(await readSetting(db, "tiers")).toEqual(before);
  });

  it.each([
    ["a Trial of no days", { tierRank: 1, days: 0 }, "days", "A Trial has to last at least 1 day."],
    [
      "a Trial of the Basic Tier",
      { tierRank: 0, days: 3 },
      "tierRank",
      "A Trial gives a paid Tier. Choose one of the paid Tiers.",
    ],
    [
      "a Trial of a Tier that does not exist",
      { tierRank: 3, days: 3 },
      "tierRank",
      "Choose one of the paid Tiers.",
    ],
    [
      "a Trial of too many days",
      { tierRank: 1, days: 31 },
      "days",
      "A Trial is a few days. Give 30 or fewer; for longer, turn Premium on for the Student.",
    ],
  ])("refuses %s", async (_case, value, path, message) => {
    const { db } = database();
    const result = await changeSetting(db, { key: "trial", value, admin, at });
    expect(refusedWith(result)[path]).toBe(message);
  });

  it.each([
    [
      "a length that is not offered",
      { paymentInstructions: "", priceLine: "", paymentMethods: [], defaultPeriodMonths: 4 },
      "defaultPeriodMonths",
    ],
    [
      "over-long instructions",
      {
        paymentInstructions: "x".repeat(2001),
        priceLine: "",
        paymentMethods: [],
        defaultPeriodMonths: 1,
      },
      "paymentInstructions",
    ],
    [
      "a missing field",
      { priceLine: "", paymentMethods: [], defaultPeriodMonths: 1 },
      "paymentInstructions",
    ],
    [
      "the wrong type",
      { paymentInstructions: 12, priceLine: "", paymentMethods: [], defaultPeriodMonths: 1 },
      "paymentInstructions",
    ],
    [
      "a missing price line",
      { paymentInstructions: "", paymentMethods: [], defaultPeriodMonths: 1 },
      "priceLine",
    ],
    [
      "missing payment methods",
      { paymentInstructions: "", priceLine: "", defaultPeriodMonths: 1 },
      "paymentMethods",
    ],
    [
      "a price line of the wrong type",
      { paymentInstructions: "", priceLine: 3, paymentMethods: [], defaultPeriodMonths: 1 },
      "priceLine",
    ],
    [
      "a price line on two lines",
      {
        paymentInstructions: "",
        priceLine: "Pay\n{prices}",
        paymentMethods: [],
        defaultPeriodMonths: 1,
      },
      "priceLine",
    ],
  ])("refuses %s in Premium", async (_case, value, path) => {
    const { db } = database();
    expect(
      refusedWith(await changeSetting(db, { key: "premium", value, admin, at })),
    ).toHaveProperty(path);
  });

  it("refuses unknown fields, and stores none", async () => {
    const { db } = database();
    const value = { tierRank: 1, days: 3, unlimited: true };
    expect((await changeSetting(db, { key: "trial", value, admin, at })).ok).toBe(false);
    expect(await readSetting(db, "trial")).not.toHaveProperty("unlimited");
  });
});

describe("the price line (ticket 01 of the Payment Methods work; stories 21 to 24)", () => {
  const premium = (priceLine: string) => ({
    paymentInstructions: "Pay with one of our QR codes.",
    priceLine,
    paymentMethods: [],
    defaultPeriodMonths: 1,
  });

  it("reads a value stored before the price line existed, with the default line", async () => {
    const { db } = database();
    await seedSettings(db);
    await db
      .update(settings)
      .set({ value: { paymentInstructions: "Pay at the shop.", defaultPeriodMonths: 2 } })
      .where(eq(settings.key, "premium"));
    expect(await readSetting(db, "premium")).toEqual({
      paymentInstructions: "Pay at the shop.",
      priceLine: PRICE_LINE,
      paymentMethods: [],
      defaultPeriodMonths: 2,
    });
  });

  it("changes an old stored value, saying only what changed", async () => {
    const { db } = database();
    await seedSettings(db);
    await db
      .update(settings)
      .set({ value: { paymentInstructions: "Pay at the shop.", defaultPeriodMonths: 1 } })
      .where(eq(settings.key, "premium"));
    const value = {
      paymentInstructions: "Pay at the shop.",
      priceLine: "",
      paymentMethods: [],
      defaultPeriodMonths: 1,
    };
    expect(await changeSetting(db, { key: "premium", value, admin, at })).toEqual({
      ok: true,
      changes: 1,
    });
    expect((await readSetting(db, "premium")).priceLine).toBe("");
  });

  it("is stored as the Admin wrote it, trimmed, with {prices} kept for the page to fill in", async () => {
    const { db } = database();
    const line = "  Pay {prices}; ask us for {prices} in cash. ";
    expect((await changeSetting(db, { key: "premium", value: premium(line), admin, at })).ok).toBe(
      true,
    );
    expect((await readSetting(db, "premium")).priceLine).toBe(
      "Pay {prices}; ask us for {prices} in cash.",
    );
  });

  it("takes 160 characters and refuses 161, with the reason", async () => {
    const { db } = database();
    const longest = premium("x".repeat(160));
    expect((await changeSetting(db, { key: "premium", value: longest, admin, at })).ok).toBe(true);
    const over = premium("x".repeat(161));
    expect(
      refusedWith(await changeSetting(db, { key: "premium", value: over, admin, at })),
    ).toEqual({ priceLine: "Use at most 160 characters." });
    expect((await readSetting(db, "premium")).priceLine).toBe("x".repeat(160));
  });

  it("has a line in the Settings History when it changes, with the old and the new words", async () => {
    const { db } = database();
    await changeSetting(db, { key: "premium", value: premium("Pay: {prices}."), admin, at });
    await changeSetting(db, { key: "premium", value: premium(""), admin, at });
    const [latest] = await settingsHistory(db);
    expect(latest).toMatchObject({ what: "Price line", from: "Pay: {prices}.", to: "empty" });
  });

  it("keeps hostile text as plain data", async () => {
    const { db } = database();
    for (const text of HOSTILE_STRINGS) {
      const line = text.replace(/\p{Cc}/gu, "").slice(0, 160);
      expect(
        (await changeSetting(db, { key: "premium", value: premium(line), admin, at })).ok,
      ).toBe(true);
      expect((await readSetting(db, "premium")).priceLine).toBe(line.trim());
    }
  });
});

describe("the band tables (ticket 23, story 243)", () => {
  it("start as the widely published Academic tables, out of 40, highest band first", () => {
    const { reading, listening } = STARTING_SETTINGS.bandTables;
    const at = (table: typeof reading, band: number) =>
      table.find((row) => row.band === band)?.from;
    expect([
      at(reading, 9),
      at(reading, 7),
      at(reading, 6),
      at(reading, 5),
      at(reading, 4),
    ]).toEqual([39, 30, 23, 15, 10]);
    expect([at(listening, 9), at(listening, 7), at(listening, 6), at(listening, 5)]).toEqual([
      39, 30, 23, 16,
    ]);
    expect(reading[0]?.band).toBe(9);
  });

  /** The starting tables with Reading's rows changed. */
  function withReading(change: (row: BandRow, index: number) => BandRow) {
    const { reading, listening } = structuredClone(STARTING_SETTINGS.bandTables);
    return { reading: reading.map(change), listening };
  }

  it("are changed by an Admin, live at once, each changed row in the history", async () => {
    const { db } = database();
    const value = withReading((row) => (row.band === 7 ? { ...row, from: 31 } : row));
    const result = await changeSetting(db, { key: "bandTables", value, admin, at });
    expect(result).toEqual({ ok: true, changes: 1 });
    expect((await readSetting(db, "bandTables")).reading).toEqual(value.reading);
    const [line] = await settingsHistory(db);
    expect(line).toMatchObject({
      what: "Reading band table, row 5",
      from: "7.0 from 30 correct",
      to: "7.0 from 31 correct",
      who: "Bikash Admin",
    });
  });

  it("say a row taken away as none in the history", async () => {
    const { db } = database();
    const { reading, listening } = await readSetting(db, "bandTables");
    const value = { reading, listening: listening.slice(0, -1) };
    expect(await changeSetting(db, { key: "bandTables", value, admin, at })).toEqual({
      ok: true,
      changes: 1,
    });
    expect((await settingsHistory(db))[0]).toMatchObject({
      what: "Listening band table, row 16",
      from: "1.0 from 1 correct",
      to: "none",
    });
  });

  it("refuse a table whose bands do not rise with the score, and store nothing", async () => {
    const { db } = database();
    const before = await readSetting(db, "bandTables");
    const value = withReading((row, index) => (index === 1 ? { ...row, band: 9 } : row));
    const result = await changeSetting(db, { key: "bandTables", value, admin, at });
    expect(refusedWith(result)).toEqual({
      "reading.0.band":
        "Bands rise with the score: give this row a higher band than the row below it.",
    });
    expect(await readSetting(db, "bandTables")).toEqual(before);
  });
});
