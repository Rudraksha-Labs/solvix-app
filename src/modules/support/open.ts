import { z } from "zod";

import type { Database, Executor } from "@/lib/db";
import { openTicketEntry, type OpenTicketEntry } from "@/lib/forms/support";
import { checkTries, type RateLimiter } from "@/lib/rate-limit";
import {
  attachFile,
  fileFacts,
  storeStream,
  type FileStorage,
  type StoreRefusal,
} from "@/modules/files";

import { SUPPORT_LIMITS } from "./limits";
import { titleOf } from "./rules";
import { supportTickets, ticketMessages } from "./tables";

/**
 * Opening a support ticket (ticket 41; stories 166 to 168 and 172): the screenshot kept first
 * through Files (checked by its content, re-encoded), then the report with its context, Open,
 * with its own number and the Student's first message, in one transaction. The context's Test
 * and question are asked of the Attempts and Question Bank modules through `contextOf`, which
 * answers them only when they are the Student's own; anything else is dropped, never trusted.
 */

/** What the page says it was on: an Attempt, a Test and a question, all to be checked. */
export type ClaimedContext = {
  readonly attemptId?: string | undefined;
  readonly testId?: string | undefined;
  readonly question?: number | undefined;
};

/** What the server found to be the Student's own, and keeps. */
export type KeptContext = {
  readonly testId: string;
  readonly testVersionId: string | null;
  readonly testTitle: string;
  readonly question: number | null;
};

export type SupportDeps = {
  readonly db: Database;
  readonly limiter: RateLimiter;
  readonly contextOf: (studentId: string, claim: ClaimedContext) => Promise<KeptContext | null>;
};

export type OpenTicketResult =
  | { readonly ok: true; readonly ticketId: string; readonly number: number }
  | { readonly ok: false; readonly reason: "invalid" | "no-screenshot" }
  | { readonly ok: false; readonly reason: "slow-down"; readonly retryAfterSeconds: number };

export type KeepScreenshotResult =
  | { readonly ok: true; readonly fileId: string }
  | { readonly ok: false; readonly reason: StoreRefusal };

const idSchema = z.uuid();
const INVALID = { ok: false, reason: "invalid" } as const;

/** Keeps a screenshot (story 166): a picture of at most 5 MB, re-encoded, under a random name. */
export async function keepScreenshot(
  db: Database,
  storage: FileStorage,
  input: {
    readonly studentId: string;
    readonly stream: AsyncIterable<Uint8Array>;
    readonly at: Date;
  },
): Promise<KeepScreenshotResult> {
  const kept = await storeStream(db, storage, {
    uploader: { userId: input.studentId, role: "student" },
    kind: "screenshot",
    stream: input.stream,
    at: input.at,
  });
  return kept.ok ? { ok: true, fileId: kept.file.id } : kept;
}

/** The Student's own screenshot, kept and not yet used by a ticket. */
async function usableScreenshot(db: Executor, studentId: string, fileId: string) {
  const file = await fileFacts(db, fileId);
  return file?.kind === "screenshot" && file.uploadedBy === studentId && !file.attached;
}

/** The Test and question the context names, when they are the Student's own; else none. */
async function keptContext(deps: SupportDeps, studentId: string, entry: OpenTicketEntry) {
  const { attemptId, testId, question } = entry.context;
  if (attemptId === undefined && testId === undefined) return null;
  return deps.contextOf(studentId, { attemptId, testId, question });
}

type Asked = OpenTicketEntry & { readonly studentId: string; readonly at: Date };

function rowOf(asked: Asked, kept: KeptContext | null): typeof supportTickets.$inferInsert {
  const { context } = asked;
  return {
    ...{ studentId: asked.studentId, subject: asked.subject, status: "open" },
    ...{ title: titleOf(asked.text), page: context.page, browser: context.browser },
    ...{ width: context.width, screenshotFileId: asked.screenshotId ?? null },
    ...{ testId: kept?.testId ?? null, testVersionId: kept?.testVersionId ?? null },
    ...{ testTitle: kept?.testTitle ?? null, question: kept?.question ?? null },
    openedAt: asked.at,
  };
}

/** Writes the ticket, its first message and keeps the screenshot, together. */
async function insertTicket(db: Database, asked: Asked, kept: KeptContext | null) {
  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .insert(supportTickets)
      .values(rowOf(asked, kept))
      .returning({ id: supportTickets.id, number: supportTickets.number });
    if (ticket === undefined) throw new Error("The support ticket was not written.");
    await tx.insert(ticketMessages).values({
      ...{ ticketId: ticket.id, kind: "student", byId: asked.studentId, byRole: "student" },
      ...{ text: asked.text, createdAt: asked.at },
    });
    const shot = asked.screenshotId;
    if (shot !== undefined && !(await attachFile(tx, shot, asked.at)))
      throw new Error("The screenshot was not kept with the ticket.");
    return ticket;
  });
}

/** Open a support ticket (stories 166 to 168): limited per Student and per address. */
export async function openTicket(
  deps: SupportDeps,
  input: {
    readonly studentId: string;
    readonly entry: unknown;
    readonly address: string;
    readonly at: Date;
  },
): Promise<OpenTicketResult> {
  const parsed = openTicketEntry.safeParse(input.entry);
  if (!parsed.success || !idSchema.safeParse(input.studentId).success) return INVALID;
  const asked = { ...parsed.data, studentId: input.studentId, at: input.at };
  const shot = asked.screenshotId;
  if (shot !== undefined && !(await usableScreenshot(deps.db, asked.studentId, shot)))
    return { ok: false, reason: "no-screenshot" };
  const tries = await checkTries(deps.limiter, SUPPORT_LIMITS.openTicket, {
    address: input.address,
    account: asked.studentId,
  });
  if (!tries.allowed)
    return { ok: false, reason: "slow-down", retryAfterSeconds: tries.retryAfterSeconds };
  const ticket = await insertTicket(
    deps.db,
    asked,
    await keptContext(deps, asked.studentId, asked),
  );
  return { ok: true, ticketId: ticket.id, number: ticket.number };
}
