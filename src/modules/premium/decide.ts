import { eq } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Database, Transaction } from "@/lib/db";
import type { RequestKind } from "@/lib/forms/premium";
import { dateWords } from "@/lib/time";
import { notify } from "@/modules/notifications";
import { readSetting } from "@/modules/settings";

import {
  endPeriodsNow,
  endTrialNow,
  idSchema,
  liveChain,
  monthsSchema,
  rankSchema,
  writePeriod,
} from "./periods";
import { planApproval, type ApprovalPlan } from "./plan";
import type { PaidRank } from "./standing";
import { premiumRequests } from "./tables";

/**
 * An Admin deciding a Premium Request (ticket 38; stories 158 to 162 and 203 to 207; ADR 0007).
 * Approving is Activation: it creates the Premium Period `planApproval` gives (a new request now,
 * a renewal after the current end, an upgrade from now to the same end date), ends a running
 * Trial, and is one transaction with the request's decision, its Admin action line and the
 * Student's notification; then the Student is emailed. Rejecting (`reject.ts`) keeps a reason the
 * Student reads. A request is decided once: a second try is answered "decided".
 */

export type Refused<R extends string> = { readonly ok: false; readonly reason: R };

export type PremiumDecidedMail = {
  readonly to: string;
  readonly studentId: string;
  readonly message: {
    readonly template: "premium-decided";
    readonly data:
      | { readonly decision: "approved"; readonly tier: string; readonly endsOn: string }
      | { readonly decision: "rejected"; readonly tier: string };
  };
};

/** What the Premium module asks of the rest of the application. */
export type PremiumAdminDeps = {
  readonly db: Database;
  /** The three Tiers' names by rank (Entitlements, from Settings). */
  readonly tierNames: () => Promise<readonly [string, string, string]>;
};

export type DecideDeps = PremiumAdminDeps & {
  /** The Student's address (Accounts), or null. */
  readonly studentEmail: (studentId: string) => Promise<string | null>;
  /** Hands one mail to the Mail module's queue. */
  readonly sendMail: (mail: PremiumDecidedMail, correlationId: string) => Promise<unknown>;
};

export type Decision = {
  readonly adminId: string;
  readonly at: Date;
  readonly correlationId: string;
};

export type ApproveRequestInput = Decision & {
  readonly requestId: string;
  /** A paid Tier by rank (1 or 2), checked here; left out to approve the Tier asked. */
  readonly tierRank?: number | undefined;
  readonly months?: number | undefined;
};

export type ApproveRequestResult =
  | {
      readonly ok: true;
      readonly kind: RequestKind;
      readonly tierName: string;
      readonly startsAt: Date;
      readonly endsAt: Date;
    }
  | Refused<"invalid" | "not-found" | "decided" | "changed">;

export const NOT_FOUND = { ok: false, reason: "not-found" } as const;
const DECIDED = { ok: false, reason: "decided" } as const;
export const INVALID = { ok: false, reason: "invalid" } as const;
const TESTS_PATH = "/tests";

const approveSchema = z.strictObject({
  requestId: idSchema,
  tierRank: rankSchema.optional(),
  months: monthsSchema.optional(),
});

export type Waiting = {
  readonly id: string;
  readonly studentId: string;
  readonly kind: RequestKind;
  readonly tierRank: PaidRank;
};

/** The request, locked until the decision is written, if it is still waiting. */
export async function lockWaiting(
  tx: Transaction,
  requestId: string,
): Promise<Waiting | typeof NOT_FOUND | typeof DECIDED> {
  const [row] = await tx
    .select()
    .from(premiumRequests)
    .where(eq(premiumRequests.id, requestId))
    .for("update");
  if (row === undefined) return NOT_FOUND;
  if (row.state !== "waiting") return DECIDED;
  return {
    id: row.id,
    studentId: row.studentId,
    kind: row.kind,
    tierRank: row.tierRank === 2 ? 2 : 1,
  };
}

type Mark = { readonly state: "approved" | "rejected"; readonly reason: string | null };

export async function markDecided(
  tx: Transaction,
  request: Waiting,
  decision: Decision & Mark,
): Promise<void> {
  await tx
    .update(premiumRequests)
    .set({
      state: decision.state,
      decidedBy: decision.adminId,
      decidedAt: decision.at,
      reason: decision.reason,
    })
    .where(eq(premiumRequests.id, request.id));
}

type Approved = Extract<ApprovalPlan, { ok: true }>;

/** Activation: end an upgrade's lower Tier now, write the period, end a running Trial. */
async function activate(
  tx: Transaction,
  request: Waiting,
  plan: Approved,
  input: ApproveRequestInput,
) {
  const ended = { at: input.at, reason: "A Premium Request was approved" };
  await endPeriodsNow(tx, plan.endNow === null ? [] : [plan.endNow], ended);
  await writePeriod(tx, {
    studentId: request.studentId,
    tierRank: plan.tierRank,
    startsAt: plan.startsAt,
    endsAt: plan.endsAt,
    createdBy: input.adminId,
    requestId: request.id,
  });
  await endTrialNow(tx, request.studentId, ended);
  await markDecided(tx, request, { ...input, state: "approved", reason: null });
}

const KIND_WORDS: Readonly<Record<RequestKind, string>> = {
  new: "Approved a Premium Request",
  renewal: "Approved a renewal",
  upgrade: "Approved an upgrade",
};

function approvedText(kind: RequestKind, tierName: string, plan: Approved, at: Date): string {
  const until = dateWords(plan.endsAt);
  if (kind === "upgrade") return `You are on ${tierName} now, until ${until}, the same end date.`;
  if (plan.startsAt > at)
    return `Your next ${tierName} Premium Period runs from ${dateWords(plan.startsAt)} to ${until}.`;
  return `You are on ${tierName} until ${until}. Module Mocks are open.`;
}

async function recordApproval(
  tx: Transaction,
  request: Waiting,
  plan: Approved,
  ctx: { input: ApproveRequestInput; tierName: string },
) {
  const { input, tierName } = ctx;
  await recordAdminAction(tx, {
    adminId: input.adminId,
    subject: "request",
    subjectId: request.id,
    what: `${KIND_WORDS[request.kind]}: ${tierName} until ${dateWords(plan.endsAt)}`,
    at: input.at,
  });
  await notify(
    tx,
    request.studentId,
    {
      kind: "request",
      title: "Your Premium Request was approved",
      text: approvedText(request.kind, tierName, plan, input.at),
      link: TESTS_PATH,
    },
    input.at,
  );
}

export async function tell(
  deps: DecideDeps,
  studentId: string,
  data: PremiumDecidedMail["message"]["data"],
  correlationId: string,
): Promise<void> {
  const to = await deps.studentEmail(studentId);
  if (to === null) return;
  await deps.sendMail(
    { to, studentId, message: { template: "premium-decided", data } },
    correlationId,
  );
}

type Chosen = z.output<typeof approveSchema>;

type ApproveContext = {
  readonly input: ApproveRequestInput;
  readonly chosen: Chosen;
  readonly names: readonly [string, string, string];
  readonly defaultMonths: number;
};

async function approveIn(tx: Transaction, ctx: ApproveContext) {
  const { input } = ctx;
  const request = await lockWaiting(tx, input.requestId);
  if ("ok" in request) return request;
  const plan = planApproval({
    kind: request.kind,
    askedRank: request.tierRank,
    chosen: { tierRank: ctx.chosen.tierRank, months: ctx.chosen.months },
    defaultMonths: ctx.defaultMonths,
    chain: await liveChain(tx, request.studentId, input.at),
    at: input.at,
  });
  if (!plan.ok) return plan;
  const tierName = ctx.names[plan.tierRank];
  await activate(tx, request, plan, input);
  await recordApproval(tx, request, plan, { input, tierName });
  return { ok: true as const, request, plan, tierName };
}

/** "Invalid" for a wrong value, "not found" for an id that is not one; null when well formed. */
export function refusalOf(
  valid: boolean,
  requestId: string,
): typeof INVALID | typeof NOT_FOUND | null {
  if (valid) return null;
  return idSchema.safeParse(requestId).success ? INVALID : NOT_FOUND;
}

async function approveContext(
  deps: DecideDeps,
  input: ApproveRequestInput,
  chosen: Chosen,
): Promise<ApproveContext> {
  const [names, premium] = await Promise.all([deps.tierNames(), readSetting(deps.db, "premium")]);
  return { input, chosen, names, defaultMonths: premium.defaultPeriodMonths };
}

/** Approve a waiting request (stories 158, 160 to 162 and 205). */
export async function approveRequest(
  deps: DecideDeps,
  input: ApproveRequestInput,
): Promise<ApproveRequestResult> {
  const checked = approveSchema.safeParse({
    requestId: input.requestId,
    tierRank: input.tierRank,
    months: input.months,
  });
  if (!checked.success) return refusalOf(false, input.requestId) ?? INVALID;
  const context = await approveContext(deps, input, checked.data);
  const done = await deps.db.transaction((tx) => approveIn(tx, context));
  if (!done.ok) return done;
  const endsOn = dateWords(done.plan.endsAt);
  await tell(
    deps,
    done.request.studentId,
    { decision: "approved", tier: done.tierName, endsOn },
    input.correlationId,
  );
  return {
    ok: true,
    kind: done.request.kind,
    tierName: done.tierName,
    startsAt: done.plan.startsAt,
    endsAt: done.plan.endsAt,
  };
}
