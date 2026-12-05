import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { isUniqueViolation, type Database, type Executor } from "@/lib/db";
import { checkTries, type RateLimiter } from "@/lib/rate-limit";
import {
  cancelRequestEntry,
  premiumRequestEntry,
  REQUEST_PATH,
  type PremiumRequestEntry,
  type RequestChoice,
  type RequestKind,
  type RequestState,
} from "@/lib/forms/premium";
import {
  attachFile,
  fileFacts,
  readAddress,
  storeStream,
  uploaderOrAdmin,
  type FileStorage,
  type ReadAddress,
  type StoreRefusal,
  type Uploader,
} from "@/modules/files";
import { notify } from "@/modules/notifications";

import { PREMIUM_LIMITS } from "./limits";
import type { PaidRank } from "./standing";
import { premiumRequests } from "./tables";

/**
 * Premium Requests, the Student's side (ticket 37; stories 155 to 157 and 164; ADR 0007): keeping
 * the proof of payment, sending a request, cancelling it while it waits, the Student's own list,
 * and a short-lived address to read a proof for its Student or an Admin. The kind and the amount
 * are the terms Entitlements gives for the Student's choice now (ADR 0003), never the browser's.
 * Ticket 38 decides requests.
 */

/** What a choice costs and what it is, as Entitlements answers it for this Student now. */
export type RequestTerms = {
  readonly kind: RequestKind;
  readonly tierRank: PaidRank;
  readonly amount: number | null;
  readonly tierName: string;
};

export type PremiumRequestMail = {
  readonly to: string;
  readonly message: {
    readonly template: "premium-request";
    readonly data: {
      readonly kind: RequestKind;
      readonly tier: string;
      readonly amount: number | null;
    };
  };
};

export type SendRequestDeps = {
  readonly db: Database;
  /** Counts the tries, so a Student cannot flood the Admins with requests (PREMIUM_LIMITS). */
  readonly limiter: RateLimiter;
  /** Entitlements' terms for this choice now, or null when it is not offered. */
  readonly terms: (
    studentId: string,
    choice: RequestChoice,
    at: Date,
  ) => Promise<RequestTerms | null>;
  /** Every active Admin's address (Accounts). */
  readonly adminEmails: () => Promise<readonly string[]>;
  /** Hands one mail to the Mail module's queue. */
  readonly sendMail: (request: PremiumRequestMail, correlationId: string) => Promise<unknown>;
};

export type SendRequestResult =
  | { readonly ok: true; readonly requestId: string }
  | {
      readonly ok: false;
      readonly reason: "invalid" | "no-proof" | "not-offered" | "already-waiting";
    }
  | { readonly ok: false; readonly reason: "slow-down"; readonly retryAfterSeconds: number };

export type StudentRequest = {
  readonly id: string;
  readonly kind: RequestKind;
  readonly tierRank: PaidRank;
  readonly amount: number | null;
  readonly state: RequestState;
  readonly note: string | null;
  readonly sentAt: Date;
  readonly cancelledAt: Date | null;
  readonly decidedAt: Date | null;
  readonly reason: string | null;
};

const idSchema = z.uuid();
const INVALID = { ok: false, reason: "invalid" } as const;
const NOT_FOUND = { ok: false, reason: "not-found" } as const;

export type KeepProofResult =
  | { readonly ok: true; readonly fileId: string }
  | { readonly ok: false; readonly reason: StoreRefusal };

/** Keeps a proof of payment (story 155): checked by its content and size, under a random name. */
export async function keepProof(
  db: Database,
  storage: FileStorage,
  input: {
    readonly studentId: string;
    readonly stream: AsyncIterable<Uint8Array>;
    readonly at: Date;
  },
): Promise<KeepProofResult> {
  const kept = await storeStream(db, storage, {
    uploader: { userId: input.studentId, role: "student" },
    kind: "proof",
    stream: input.stream,
    at: input.at,
  });
  return kept.ok ? { ok: true, fileId: kept.file.id } : kept;
}

/** The Student's own proof, kept and not yet used by a request. */
async function usableProof(db: Executor, studentId: string, proofId: string): Promise<boolean> {
  const file = await fileFacts(db, proofId);
  return file?.kind === "proof" && file.uploadedBy === studentId && !file.attached;
}

type Row = typeof premiumRequests.$inferInsert;

/** Writes the request, keeps its proof and tells the Student, together; null for a second. */
async function insertRequest(db: Database, row: Row, tierName: string): Promise<string | null> {
  try {
    return await db.transaction(async (tx) => {
      const [written] = await tx
        .insert(premiumRequests)
        .values(row)
        .returning({ id: premiumRequests.id });
      if (written === undefined || !(await attachFile(tx, row.proofFileId, row.sentAt)))
        throw new Error("The Premium Request was not written.");
      await notify(tx, row.studentId, {
        kind: "request",
        title: "Your Premium Request was sent",
        text: `An Admin will check your payment for ${tierName} by hand, usually within a day.`,
        link: REQUEST_PATH,
      });
      return written.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

type Asked = PremiumRequestEntry & { readonly studentId: string; readonly at: Date };

/** The request as stored: the Student's proof and note, and the terms Entitlements gave. */
function rowOf(asked: Asked, terms: RequestTerms): Row {
  return {
    ...{ studentId: asked.studentId, kind: terms.kind, tierRank: terms.tierRank },
    ...{ amount: terms.amount, proofFileId: asked.proofId, sentAt: asked.at },
    note: asked.note === "" ? null : asked.note,
  };
}

async function tellAdmins(deps: SendRequestDeps, terms: RequestTerms, correlationId: string) {
  const data = { kind: terms.kind, tier: terms.tierName, amount: terms.amount };
  const admins = await deps.adminEmails();
  for (const to of admins)
    await deps.sendMail({ to, message: { template: "premium-request", data } }, correlationId);
}

type SlowDown = Extract<SendRequestResult, { reason: "slow-down" }>;

/** Count this try (PREMIUM_LIMITS): a refusal when it is one too many, otherwise null. */
async function slowedDown(
  limiter: RateLimiter,
  input: { readonly studentId: string; readonly address: string },
): Promise<SlowDown | null> {
  const trier = { address: input.address, account: input.studentId };
  const tries = await checkTries(limiter, PREMIUM_LIMITS.sendRequest, trier);
  return tries.allowed ? null : { ok: false, reason: "slow-down", ...tries };
}

/**
 * Send a Premium Request (stories 155 to 157): at most one waits; the Admins are emailed. Every
 * try counts towards PREMIUM_LIMITS, by the Student and by their network address.
 */
export async function sendPremiumRequest(
  deps: SendRequestDeps,
  input: {
    readonly studentId: string;
    readonly entry: unknown;
    readonly address: string;
    readonly at: Date;
    readonly correlationId: string;
  },
): Promise<SendRequestResult> {
  const entry = premiumRequestEntry.safeParse(input.entry);
  if (!entry.success || !idSchema.safeParse(input.studentId).success) return INVALID;
  const slowDown = await slowedDown(deps.limiter, input);
  if (slowDown !== null) return slowDown;
  const asked = { ...entry.data, studentId: input.studentId, at: input.at };
  if (!(await usableProof(deps.db, asked.studentId, asked.proofId)))
    return { ok: false, reason: "no-proof" };
  const terms = await deps.terms(asked.studentId, asked.choice, asked.at);
  if (terms === null) return { ok: false, reason: "not-offered" };
  const requestId = await insertRequest(deps.db, rowOf(asked, terms), terms.tierName);
  if (requestId === null) return { ok: false, reason: "already-waiting" };
  await tellAdmins(deps, terms, input.correlationId);
  return { ok: true, requestId };
}

/** Cancel the Student's own waiting request (story 157); anything else is "not found". */
export async function cancelPremiumRequest(
  db: Executor,
  studentId: string,
  entry: unknown,
  at: Date,
): Promise<{ readonly ok: true } | typeof NOT_FOUND> {
  const parsed = cancelRequestEntry.safeParse(entry);
  if (!parsed.success || !idSchema.safeParse(studentId).success) return NOT_FOUND;
  const cancelled = await db
    .update(premiumRequests)
    .set({ state: "cancelled", cancelledAt: at })
    .where(
      and(
        eq(premiumRequests.id, parsed.data.requestId),
        eq(premiumRequests.studentId, studentId),
        eq(premiumRequests.state, "waiting"),
      ),
    )
    .returning({ id: premiumRequests.id });
  return cancelled.length > 0 ? { ok: true } : NOT_FOUND;
}

function shownOf(row: typeof premiumRequests.$inferSelect): StudentRequest {
  return {
    id: row.id,
    kind: row.kind,
    tierRank: row.tierRank === 2 ? 2 : 1,
    amount: row.amount,
    state: row.state,
    note: row.note,
    sentAt: row.sentAt,
    cancelledAt: row.cancelledAt,
    decidedAt: row.decidedAt,
    reason: row.reason,
  };
}

/** The Student's own requests, newest first (story 157). */
export async function studentRequests(
  db: Executor,
  studentId: string,
): Promise<readonly StudentRequest[]> {
  if (!idSchema.safeParse(studentId).success) return [];
  const rows = await db
    .select()
    .from(premiumRequests)
    .where(eq(premiumRequests.studentId, studentId))
    .orderBy(desc(premiumRequests.sentAt));
  return rows.map(shownOf);
}

/**
 * A short-lived address to read a request's proof (story 164): for the Student who sent it and
 * for an Admin; null for anyone else, an unknown request, or an id that is not one.
 */
export async function proofAddress(
  db: Executor,
  storage: FileStorage,
  input: { readonly requestId: string; readonly reader: Uploader; readonly at: Date },
): Promise<ReadAddress | null> {
  if (!idSchema.safeParse(input.requestId).success) return null;
  const [row] = await db
    .select({ studentId: premiumRequests.studentId, fileId: premiumRequests.proofFileId })
    .from(premiumRequests)
    .where(eq(premiumRequests.id, input.requestId));
  const { reader } = input;
  if (row === undefined || (reader.role !== "admin" && row.studentId !== reader.userId))
    return null;
  return readAddress(db, storage, {
    fileId: row.fileId,
    at: input.at,
    mayRead: uploaderOrAdmin(reader),
  });
}
