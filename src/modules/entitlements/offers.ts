import type { Executor } from "@/lib/db";
import type { TestKind } from "@/lib/test-format";

import type { AllowanceLine } from "./allowance";
import { allowanceFrom } from "./monthly";
import { rulesAt, type RulesAt } from "./tier";
import { tierGives } from "./trial";

/**
 * What the Tests page may offer this Student for each Test Kind (ticket 24; stories 56 and 67),
 * from the Tier rules in Settings (ADR 0003), never from a rule on the page: open with how many
 * are left; none left this month (when the count starts again, and whether to offer Premium);
 * or locked, with the first Tier that includes it and what that Tier gives, in words.
 */
export type KindOffer =
  | { readonly state: "open"; readonly left: number }
  | { readonly state: "none-left"; readonly offerPremium: boolean }
  | {
      readonly state: "locked";
      readonly comesWith: string | null;
      readonly gives: readonly string[];
    };

export type MockOffers = {
  readonly restartsAt: Date;
  readonly kinds: Readonly<Record<TestKind, KindOffer>>;
};

function offerOf(rules: RulesAt, line: AllowanceLine): KindOffer {
  if (line.left > 0) return { state: "open", left: line.left };
  if (line.total > 0) {
    const { rank, trial } = rules.standing;
    return { state: "none-left", offerPremium: rank === 0 || trial };
  }
  const tier = rules.tiers.find((item) => item.allowance[line.kind] > 0);
  return {
    state: "locked",
    comesWith: line.comesWith,
    gives: tier === undefined ? [] : tierGives(tier),
  };
}

function lineOf(lines: readonly AllowanceLine[], kind: TestKind): AllowanceLine {
  const line = lines.find((item) => item.kind === kind);
  if (line === undefined) throw new Error("Every kind of mock has an allowance line.");
  return line;
}

/** Read fresh on every call, so a change to Settings shows on the next page (story 57). */
export async function mockOffers(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<MockOffers> {
  const rules = await rulesAt(db, studentId, at);
  const allowance = await allowanceFrom(db, studentId, at, rules);
  return {
    restartsAt: allowance.restartsAt,
    kinds: {
      express: offerOf(rules, lineOf(allowance.kinds, "express")),
      module: offerOf(rules, lineOf(allowance.kinds, "module")),
    },
  };
}
