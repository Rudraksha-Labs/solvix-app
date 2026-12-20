import type { BandRow, BandTablesSetting } from "@/lib/forms/band-tables";
import { PRICE_LINE_START } from "@/lib/forms/price-line";
import type { PremiumSetting, TiersSetting, TrialSetting } from "@/lib/forms/settings";

/**
 * The starting values of the Settings (TRD 5.3; decisions 12, 81, 89 to 91 and 114), seeded once
 * on first deploy and never again, then owned by the admin area (ticket 10). Code reads a
 * Setting through this module; nothing else holds these values.
 */
const TIERS: TiersSetting = [
  {
    name: "Basic",
    price: null,
    description: "",
    allowance: { express: 8, module: 0, full: 0 },
    result: { bandScore: false, explanations: false, writingMarking: "none" },
  },
  {
    name: "Plus",
    price: null,
    description: "",
    allowance: { express: 40, module: 20, full: 5 },
    result: { bandScore: true, explanations: false, writingMarking: "bands" },
  },
  {
    name: "Max",
    price: null,
    description: "",
    allowance: { express: 60, module: 30, full: 10 },
    result: { bandScore: true, explanations: true, writingMarking: "detailed" },
  },
];

const PREMIUM: PremiumSetting = {
  paymentInstructions: "",
  priceLine: PRICE_LINE_START,
  paymentMethods: [],
  defaultPeriodMonths: 1,
};

const TRIAL: TrialSetting = { tierRank: 1, days: 3 };

/** A table from the fewest correct answers for each band, 9.0 first, in rows of [from, band]. */
const table = (rows: readonly (readonly [from: number, band: number])[]): BandRow[] =>
  rows.map(([from, band]) => ({ from, band }));

/**
 * The band tables (TRD 5.3; story 243): the widely published Academic tables for 9.0 down to
 * 2.5, and below them 2 correct for 2.0 and 1 for 1.0; none correct is 0. An Admin tunes them.
 */
const BAND_TABLES: BandTablesSetting = {
  reading: table([
    [39, 9],
    [37, 8.5],
    [35, 8],
    [33, 7.5],
    [30, 7],
    [27, 6.5],
    [23, 6],
    [19, 5.5],
    [15, 5],
    [13, 4.5],
    [10, 4],
    [8, 3.5],
    [6, 3],
    [4, 2.5],
    [2, 2],
    [1, 1],
  ]),
  listening: table([
    [39, 9],
    [37, 8.5],
    [35, 8],
    [32, 7.5],
    [30, 7],
    [26, 6.5],
    [23, 6],
    [18, 5.5],
    [16, 5],
    [13, 4.5],
    [10, 4],
    [8, 3.5],
    [6, 3],
    [4, 2.5],
    [2, 2],
    [1, 1],
  ]),
};

export const STARTING_SETTINGS = {
  tiers: TIERS,
  premium: PREMIUM,
  trial: TRIAL,
  bandTables: BAND_TABLES,
  /** Not set until an Admin chooses the provider and gives its key (TRD 5.3; ticket 30). */
  aiProvider: null,
} as const;
