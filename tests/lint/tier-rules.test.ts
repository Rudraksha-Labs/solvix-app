import { RuleTester } from "eslint";

import { tierRules } from "../../eslint-rules/index.mjs";

// Ticket 14 (ADR 0003): nothing outside the Entitlements module reads the Tier rules. The rule
// refuses reading the "tiers" or "trial" Setting, or a Setting named by anything but a string;
// eslint.config.mjs switches it off where reading them is the job (Settings, Entitlements, the
// admin Settings page and tests).
const tester = new RuleTester();

tester.run("tier-rules", tierRules, {
  valid: [
    { code: 'readSetting(db, "premium");' },
    { code: 'settings.readSetting(db, "premium");' },
    { code: 'read(db, "tiers");' },
    { code: "studentTier(db, studentId);" },
  ],
  invalid: [
    { code: 'readSetting(db, "tiers");', errors: [{ messageId: "tierRules" }] },
    { code: 'await readSetting(tx, "trial");', errors: [{ messageId: "tierRules" }] },
    { code: 'settings.readSetting(db, "tiers");', errors: [{ messageId: "tierRules" }] },
    { code: "readSetting(db, key);", errors: [{ messageId: "namedKey" }] },
    { code: "readSetting(db, `tiers`);", errors: [{ messageId: "namedKey" }] },
  ],
});
