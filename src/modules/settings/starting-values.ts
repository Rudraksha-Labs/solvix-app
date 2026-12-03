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

const PREMIUM: PremiumSetting = { paymentInstructions: "", defaultPeriodMonths: 1 };

const TRIAL: TrialSetting = { tierRank: 1, days: 3 };

export const STARTING_SETTINGS = { tiers: TIERS, premium: PREMIUM, trial: TRIAL } as const;
