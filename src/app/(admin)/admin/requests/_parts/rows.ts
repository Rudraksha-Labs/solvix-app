import "server-only";

import type { Executor } from "@/lib/db";
import type { RequestKind } from "@/lib/forms/premium";
import { adminNamesByIds, studentsByIds } from "@/modules/accounts";
import { studentLink } from "@/modules/consultancies";
import { studentTier, tierNames } from "@/modules/entitlements";
import { fileFacts } from "@/modules/files";
import {
  approvalPreview,
  decidedRequests,
  premiumCover,
  studentRequests,
  waitingRequests,
  type PaidRank,
  type WaitingRequest,
} from "@/modules/premium";

import { earlierWords, outcomeWords } from "./words";

/**
 * The Premium Requests page's rows (stories 203 to 207), put together from the modules that own
 * them (each reads only its own tables): the requests and what approving gives from Premium, the
 * Students' and Admins' names from Accounts, the Consultancy from Consultancies, the Tier now and
 * the Tiers' names from Entitlements, and the proof's kind from Files.
 */

type Names = readonly [string, string, string];

export type WaitingRow = {
  readonly id: string;
  readonly name: string;
  readonly kind: RequestKind;
  readonly tier: { readonly name: string; readonly rank: PaidRank };
  readonly amount: number | null;
  readonly sentAt: Date;
};

/** What approving the open request offers (story 205). */
export type ApprovalShown =
  | {
      readonly kind: "choose";
      readonly askedRank: PaidRank;
      readonly startsAt: Date;
      readonly defaultMonths: number;
      readonly tiers: readonly { readonly rank: PaidRank; readonly name: string }[];
    }
  | {
      readonly kind: "upgrade";
      readonly from: string;
      readonly to: string;
      readonly endsAt: Date;
    }
  | { readonly kind: "changed" };

export type OpenRequest = {
  readonly id: string;
  readonly studentId: string;
  readonly name: string;
  readonly email: string;
  readonly consultancy: string | null;
  readonly tierNow: {
    readonly name: string;
    readonly rank: 0 | 1 | 2;
    readonly trial: boolean;
    readonly endsAt: Date | null;
  };
  readonly kind: RequestKind;
  readonly tier: { readonly name: string; readonly rank: PaidRank };
  readonly amount: number | null;
  readonly note: string | null;
  readonly sentAt: Date;
  readonly proof: { readonly href: string; readonly picture: boolean };
  readonly earlier: readonly string[];
  readonly approval: ApprovalShown;
};

export type DecidedRow = {
  readonly id: string;
  readonly name: string;
  readonly tier: { readonly name: string; readonly rank: PaidRank };
  readonly state: "approved" | "rejected";
  readonly decidedBy: string;
  readonly decidedAt: Date | null;
  readonly outcome: string;
};

async function namesOf(db: Executor, ids: readonly string[]) {
  return new Map((await studentsByIds(db, ids)).map((person) => [person.id, person.name]));
}

/** The waiting requests, oldest first (story 203). */
export async function waitingRows(
  db: Executor,
  requests: readonly WaitingRequest[],
  names: Names,
): Promise<readonly WaitingRow[]> {
  const people = await namesOf(
    db,
    requests.map((request) => request.studentId),
  );
  return requests.map((request) => ({
    id: request.id,
    name: people.get(request.studentId) ?? "A Student",
    kind: request.kind,
    tier: { name: names[request.tierRank], rank: request.tierRank },
    amount: request.amount,
    sentAt: request.sentAt,
  }));
}

async function approvalOf(
  db: Executor,
  request: WaitingRequest,
  context: { readonly names: Names; readonly now: Date },
): Promise<ApprovalShown> {
  const { plan, defaultMonths } = await approvalPreview(db, request, context.now);
  if (!plan.ok) return { kind: "changed" };
  const { names } = context;
  if (request.kind === "upgrade")
    return { kind: "upgrade", from: names[1], to: names[2], endsAt: plan.endsAt };
  return {
    kind: "choose",
    askedRank: request.tierRank,
    startsAt: plan.startsAt,
    defaultMonths,
    tiers: [
      { rank: 1, name: names[1] },
      { rank: 2, name: names[2] },
    ],
  };
}

async function earlierOf(db: Executor, request: WaitingRequest, names: Names) {
  const all = await studentRequests(db, request.studentId);
  return all
    .filter((other) => other.id !== request.id)
    .map((other) => earlierWords({ ...other, tierName: names[other.tierRank] }));
}

async function tierNowOf(db: Executor, studentId: string, now: Date) {
  const [tier, cover] = await Promise.all([
    studentTier(db, studentId, now),
    premiumCover(db, studentId, now),
  ]);
  return { name: tier.name, rank: tier.rank, trial: tier.trial, endsAt: cover?.endsAt ?? null };
}

async function aboutStudent(db: Executor, studentId: string, now: Date) {
  const [people, link, tierNow] = await Promise.all([
    studentsByIds(db, [studentId]),
    studentLink(db, studentId),
    tierNowOf(db, studentId, now),
  ]);
  return {
    name: people[0]?.name ?? "A Student",
    email: people[0]?.email ?? "",
    consultancy: link?.state === "approved" ? link.consultancy : null,
    tierNow,
  };
}

/** The open request with everything an Admin checks before deciding (stories 204 and 205). */
export async function openRequest(
  db: Executor,
  request: WaitingRequest,
  context: { readonly names: Names; readonly now: Date },
): Promise<OpenRequest> {
  const [student, earlier, approval, proof] = await Promise.all([
    aboutStudent(db, request.studentId, context.now),
    earlierOf(db, request, context.names),
    approvalOf(db, request, context),
    fileFacts(db, request.proofFileId),
  ]);
  return {
    ...request,
    ...student,
    tier: { name: context.names[request.tierRank], rank: request.tierRank },
    proof: { href: `/api/premium-requests/${request.id}/proof`, picture: proof?.format !== "pdf" },
    earlier,
    approval,
  };
}

/** The decided requests, newest first, with who decided and what came of it (story 207). */
export async function decidedRows(db: Executor, names: Names): Promise<readonly DecidedRow[]> {
  const rows = await decidedRequests(db);
  const [people, admins] = await Promise.all([
    namesOf(
      db,
      rows.map((row) => row.studentId),
    ),
    adminNamesByIds(
      db,
      rows.flatMap((row) => (row.decidedBy === null ? [] : [row.decidedBy])),
    ),
  ]);
  return rows.map((row) => ({
    id: row.id,
    name: people.get(row.studentId) ?? "A Student",
    tier: { name: names[row.tierRank], rank: row.tierRank },
    state: row.state,
    decidedBy: admins.get(row.decidedBy ?? "") ?? "An Admin",
    decidedAt: row.decidedAt,
    outcome: outcomeWords(row),
  }));
}

export type RequestsPage = {
  readonly waiting: readonly WaitingRow[];
  readonly decided: readonly DecidedRow[];
  readonly detail: OpenRequest | null;
};

/**
 * Everything the page shows, read at one moment; the request asked for opened, else none (it
 * opens in a pop-up only when chosen; owner, 6 December 2026).
 */
export async function requestsPage(
  db: Executor,
  open: string | undefined,
  now: Date,
): Promise<RequestsPage> {
  const base = { requests: await waitingRequests(db), names: await tierNames(db) };
  const chosen = base.requests.find((request) => request.id === open);
  const [waiting, decided, detail] = await Promise.all([
    waitingRows(db, base.requests, base.names),
    decidedRows(db, base.names),
    chosen === undefined ? null : openRequest(db, chosen, { names: base.names, now }),
  ]);
  return { waiting, decided, detail };
}
