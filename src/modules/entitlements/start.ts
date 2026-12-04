import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import type { Executor, Transaction } from "@/lib/db";
import { MOCK_KINDS, TIER_RANKS, WRITING_MARKING, type MockKind } from "@/lib/forms/settings";
import { nepalMonth } from "@/lib/time";
import { readSetting } from "@/modules/settings";

import type { AllowanceLine } from "./allowance";
import { allowanceFrom } from "./monthly";
import { allowanceUses } from "./tables";
import { rulesAt, type RulesAt } from "./tier";

/**
 * What a Result for an Attempt includes, copied into the Attempt when it starts (spec, What a
 * Result shows; story 138): the kind of mock, the Tier's rank, whether it was a Trial, and the
 * Result features. An Express Mock's Result is the same on every Tier. Results read this copy,
 * never the Student's Tier today; `entitlementCopy` reads it back from where it is stored.
 */
export const entitlementCopy = z.strictObject({
  kind: z.enum(MOCK_KINDS),
  tierRank: z.union(TIER_RANKS.map((rank) => z.literal(rank))),
  trial: z.boolean(),
  result: z.strictObject({
    bandScore: z.boolean(),
    explanations: z.boolean(),
    writingMarking: z.enum(WRITING_MARKING),
  }),
});

export type EntitlementCopy = z.output<typeof entitlementCopy>;

/**
 * May this Student start a mock of this kind now, and if not why (stories 52, 53, 56, 67): with
 * what is left before this one and the copy; or none of this kind on their Tier (and the first
 * Tier that has some); or none left this month (when it starts again, and whether to offer
 * Premium: on Basic or a Trial).
 */
export type StartDecision =
  | { readonly ok: true; readonly left: number; readonly copy: EntitlementCopy }
  | { readonly ok: false; readonly reason: "not-on-tier"; readonly comesWith: string | null }
  | {
      readonly ok: false;
      readonly reason: "none-left";
      readonly restartsAt: Date;
      readonly offerPremium: boolean;
    };

export type StartQuestion = {
  readonly studentId: string;
  readonly kind: MockKind;
  readonly at: Date;
};

const NO_FEATURES = { bandScore: false, explanations: false, writingMarking: "none" } as const;

function copyOf(rules: RulesAt, kind: MockKind): EntitlementCopy {
  const { rank, trial } = rules.standing;
  const result = kind === "express" ? NO_FEATURES : rules.tiers[rank].result;
  return { kind, tierRank: rank, trial, result: { ...result } };
}

function refusal(rules: RulesAt, line: AllowanceLine, restartsAt: Date): StartDecision {
  if (line.total === 0) return { ok: false, reason: "not-on-tier", comesWith: line.comesWith };
  const offerPremium = rules.standing.rank === 0 || rules.standing.trial;
  return { ok: false, reason: "none-left", restartsAt, offerPremium };
}

async function decide(db: Executor, question: StartQuestion): Promise<StartDecision> {
  const rules = await rulesAt(db, question.studentId, question.at);
  const allowance = await allowanceFrom(db, question.studentId, question.at, rules);
  const line = allowance.kinds.find((item) => item.kind === question.kind);
  if (line === undefined) throw new Error("Every kind of mock has an allowance line.");
  if (line.left > 0) return { ok: true, left: line.left, copy: copyOf(rules, question.kind) };
  return refusal(rules, line, allowance.restartsAt);
}

/** Ask, without using anything (the start page and its confirmation, story 70 and 71). */
export async function mayStart(db: Executor, question: StartQuestion): Promise<StartDecision> {
  return decide(db, question);
}

/**
 * Count a mock as started (story 54), inside the transaction that records the Attempt (ticket
 * 19): decided again under a lock on the Student, so two starts at once never use the last mock
 * twice, and counted for the Nepal month it started in. Refused as `mayStart` would; an Attempt
 * already counted is refused by the database.
 */
export async function useAllowance(
  tx: Transaction,
  question: StartQuestion & { readonly attemptId: string },
): Promise<StartDecision> {
  const { studentId, kind, at, attemptId } = question;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`allowance:${studentId}`}))`);
  const decision = await decide(tx, question);
  if (decision.ok) {
    await tx
      .insert(allowanceUses)
      .values({ studentId, kind, attemptId, at, month: nepalMonth(at) });
  }
  return decision;
}

/**
 * Gives back the use an Attempt counted (story 108): only for an Attempt cancelled because its
 * Listening recording could not be played before it ever started. Nothing for an unknown one.
 */
export async function returnAllowance(tx: Transaction, attemptId: string): Promise<void> {
  await tx.delete(allowanceUses).where(eq(allowanceUses.attemptId, attemptId));
}

/**
 * What the highest Tier gives a mock of this kind, by the Settings now, with the Tier's name: the
 * copy an Admin's preview of a Test is shown with (ticket 29, story 225). Nothing is used.
 */
export async function highestTierCopy(
  db: Executor,
  kind: MockKind,
): Promise<{ readonly tierName: string; readonly copy: EntitlementCopy }> {
  const highest = (await readSetting(db, "tiers"))[2];
  const result = kind === "express" ? NO_FEATURES : highest.result;
  return {
    tierName: highest.name,
    copy: { kind, tierRank: 2, trial: false, result: { ...result } },
  };
}
