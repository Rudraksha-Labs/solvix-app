import "server-only";

import { adminActionsAboutAny } from "@/lib/admin-actions";
import type { Database } from "@/lib/db";
import type { RequestKind, RequestState } from "@/lib/forms/premium";
import { adminNamesByIds, type StudentAccount } from "@/modules/accounts";
import { studentLink, studentLinkIds, type StudentLink } from "@/modules/consultancies";
import {
  monthlyAllowance,
  tierNames,
  trialTerms,
  type MonthlyAllowance,
  type TrialTerms,
} from "@/modules/entitlements";
import { studentRequests, studentTrial } from "@/modules/premium";
import { resultsPage, type ResultsPage } from "@/modules/results";

import type { TrialFact } from "./student-words";

/**
 * One Student as an Admin sees them (ticket 40; stories 184 and 187 to 191), put together from
 * the modules that own each part: the Consultancy Link from Consultancies, the Trial and the
 * Premium Requests from Premium, the Monthly Allowance and the Trial's terms from Entitlements,
 * the Attempts with their figures from Results, and the history of actions from the Admin action
 * record (the Student, their links and their requests), with the Admins' names from Accounts.
 */

export type LinkShown = StudentLink & { readonly decidedByName: string | null };

export type RequestRow = {
  readonly id: string;
  readonly kind: RequestKind;
  readonly tierName: string;
  readonly state: RequestState;
  readonly sentAt: Date;
  readonly amount: number | null;
  readonly reason: string | null;
};

export type HistoryLine = {
  readonly at: Date;
  readonly who: string;
  readonly what: string;
  readonly reason: string | null;
};

export type StudentFacts = {
  readonly link: LinkShown | null;
  readonly trial: TrialFact | null;
  /** May an Admin start a Trial by hand now: linked, never had one, not paying, active. */
  readonly mayStartTrial: boolean;
  /** The Trial's Tier and days from Settings, and when one started now would end. */
  readonly trialTerms: TrialTerms & { readonly endsAt: Date };
  readonly allowance: MonthlyAllowance;
  readonly attempts: ResultsPage;
  readonly requests: readonly RequestRow[];
  readonly history: readonly HistoryLine[];
};

async function linkOf(db: Database, studentId: string): Promise<LinkShown | null> {
  const link = await studentLink(db, studentId);
  if (link === null) return null;
  const names = await adminNamesByIds(db, link.decidedBy === null ? [] : [link.decidedBy]);
  return { ...link, decidedByName: names.get(link.decidedBy ?? "") ?? null };
}

async function trialOf(db: Database, studentId: string, now: Date): Promise<TrialFact | null> {
  const [trial, names] = await Promise.all([studentTrial(db, studentId, now), tierNames(db)]);
  if (trial === null) return null;
  const { startsAt, endsAt, days } = trial;
  return {
    tierName: names[trial.tierRank],
    startsAt,
    endsAt,
    days,
    running: trial.state === "running",
  };
}

async function requestsOf(db: Database, studentId: string): Promise<readonly RequestRow[]> {
  const [requests, names] = await Promise.all([studentRequests(db, studentId), tierNames(db)]);
  return requests.map((request) => ({
    ...{ id: request.id, kind: request.kind, tierName: names[request.tierRank] },
    ...{ state: request.state, sentAt: request.sentAt, amount: request.amount },
    reason: request.reason,
  }));
}

/** Every Admin's action on the Student, their links and their requests, then the sign-up. */
async function historyOf(
  db: Database,
  account: StudentAccount,
  requestIds: readonly string[],
): Promise<readonly HistoryLine[]> {
  const linkIds = await studentLinkIds(db, account.id);
  const actions = await adminActionsAboutAny(db, {
    student: [account.id],
    link: linkIds,
    request: requestIds,
  });
  const names = await adminNamesByIds(
    db,
    actions.map((action) => action.adminId),
  );
  const lines = actions.map((action) => ({
    ...{ at: action.at, who: names.get(action.adminId) ?? "An Admin" },
    ...{ what: action.what, reason: action.reason },
  }));
  return [...lines, { at: account.joinedAt, who: account.name, what: "Signed up", reason: null }];
}

type Context = { readonly now: Date; readonly paying: boolean; readonly attemptsPage: number };

const DAY_MS = 24 * 60 * 60 * 1000;

/** The Trial's terms from Settings, with the day a Trial started now would end. */
async function termsOf(db: Database, now: Date): Promise<StudentFacts["trialTerms"]> {
  const terms = await trialTerms(db);
  return { ...terms, endsAt: new Date(now.getTime() + terms.days * DAY_MS) };
}

/** The Consultancy Link, the Trial and the Trial's terms. */
async function linkAndTrial(db: Database, studentId: string, now: Date) {
  const [link, trial, trialTerms] = await Promise.all([
    linkOf(db, studentId),
    trialOf(db, studentId, now),
    termsOf(db, now),
  ]);
  return { link, trial, trialTerms };
}

/** The Monthly Allowance, a page of Attempts and the Premium Requests. */
async function usesOf(db: Database, studentId: string, context: Context) {
  const page = { studentId, kind: null, module: null, page: context.attemptsPage };
  const [allowance, attempts, requests] = await Promise.all([
    monthlyAllowance(db, studentId, context.now),
    resultsPage(db, page, context.now),
    requestsOf(db, studentId),
  ]);
  return { allowance, attempts, requests };
}

/** Everything read at once, each from the module that owns it. */
async function partsOf(db: Database, studentId: string, context: Context) {
  const [first, second] = await Promise.all([
    linkAndTrial(db, studentId, context.now),
    usesOf(db, studentId, context),
  ]);
  return { ...first, ...second };
}

export async function studentFacts(
  db: Database,
  account: StudentAccount,
  context: Context,
): Promise<StudentFacts> {
  const parts = await partsOf(db, account.id, context);
  const linked = parts.link?.state === "approved";
  return {
    ...parts,
    mayStartTrial: linked && parts.trial === null && !context.paying && account.active,
    history: await historyOf(
      db,
      account,
      parts.requests.map((request) => request.id),
    ),
  };
}
