/**
 * ADR 0003 (ticket 14): the Tier rules are read in one place. Only the Entitlements module turns
 * Tiers and the Trial into what a Student may do, so `readSetting(…, "tiers")` and
 * `readSetting(…, "trial")` are refused everywhere else, and so is a Setting named by anything
 * but a plain string (which could hide either). eslint.config.mjs switches the rule off where
 * reading them is the job: the Settings module, the Entitlements module, the admin Settings page
 * and tests.
 */
const TIER_KEYS = new Set(["tiers", "trial"]);

/** @param {import("estree").CallExpression["callee"]} callee */
function isReadSetting(callee) {
  if (callee.type === "Identifier") return callee.name === "readSetting";
  return (
    callee.type === "MemberExpression" &&
    callee.property.type === "Identifier" &&
    callee.property.name === "readSetting"
  );
}

/** @type {import("eslint").Rule.RuleModule} */
export const tierRules = {
  meta: {
    type: "problem",
    docs: { description: "Read the Tier rules only through the Entitlements module." },
    schema: [],
    messages: {
      tierRules:
        'Ask the Entitlements module ("@/modules/entitlements") instead: it is the one place that reads the Tier rules (ADR 0003).',
      namedKey: "Name the Setting with a plain string, so the Tier rules cannot be read unseen.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!isReadSetting(node.callee)) return;
        const key = node.arguments[1];
        if (key === undefined) return;
        if (key.type !== "Literal" || typeof key.value !== "string") {
          context.report({ node, messageId: "namedKey" });
        } else if (TIER_KEYS.has(key.value)) {
          context.report({ node, messageId: "tierRules" });
        }
      },
    };
  },
};
