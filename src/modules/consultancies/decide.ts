import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Executor, Transaction } from "@/lib/db";
import { rejectLinkForm } from "@/lib/forms/consultancies";
import { dateWords } from "@/lib/time";
import { trialTerms } from "@/modules/entitlements";
import { notify } from "@/modules/notifications";
import { startTrial } from "@/modules/premium";

import { consultancies, consultancyLinks } from "./tables";

/**
 * An Admin deciding a Consultancy Link (stories 199 to 202). Approving links the Student for
 * good and asks Premium to start a Trial of the Trial's Tier for the Trial's days (Settings,
 * through Entitlements), only for a Student on Basic who never had one (story 31); rejecting keeps
 * a reason the Student reads. Each decision is one transaction with its Admin action line and the
 * Student's notification. A link is decided once: a second try is answered "decided".
 */

type Refused<R extends string> = { readonly ok: false; readonly reason: R };

export type ApproveLinkResult =
  | {
      readonly ok: true;
      readonly consultancy: string;
      readonly trial: {
        readonly tierName: string;
        readonly days: number;
        readonly endsAt: Date;
      } | null;
      /** Why no Trial started: the Student pays, or has had theirs. */
      readonly noTrial: "paying" | "had" | null;
    }
  | Refused<"not-found" | "decided">;

export type RejectLinkResult =
  | { readonly ok: true; readonly consultancy: string }
  | Refused<"invalid" | "not-found" | "decided">;

export type LinkDecision = { readonly linkId: string; readonly adminId: string; readonly at: Date };

const NOT_FOUND = { ok: false, reason: "not-found" } as const;
const DECIDED = { ok: false, reason: "decided" } as const;
const SETTINGS_PAGE = "/settings/consultancy";
const idSchema = z.uuid();

type Waiting = { readonly studentId: string; readonly consultancy: string };

/** The link, locked until the decision is written, if it is still waiting. */
async function lockWaiting(
  tx: Transaction,
  linkId: string,
): Promise<Waiting | typeof NOT_FOUND | typeof DECIDED> {
  const [row] = await tx
    .select({ link: consultancyLinks, consultancy: consultancies.name })
    .from(consultancyLinks)
    .innerJoin(consultancies, eq(consultancies.id, consultancyLinks.consultancyId))
    .where(eq(consultancyLinks.id, linkId))
    .for("update", { of: consultancyLinks });
  if (row === undefined) return NOT_FOUND;
  if (row.link.state !== "waiting") return DECIDED;
  return { studentId: row.link.studentId, consultancy: row.consultancy };
}

type Mark = LinkDecision & {
  readonly state: "approved" | "rejected";
  readonly reason: string | null;
};

async function markDecided(tx: Transaction, mark: Mark): Promise<void> {
  await tx
    .update(consultancyLinks)
    .set({ state: mark.state, decidedBy: mark.adminId, decidedAt: mark.at, reason: mark.reason })
    .where(eq(consultancyLinks.id, mark.linkId));
}

type TrialOutcome = Pick<ApproveLinkResult & { ok: true }, "trial" | "noTrial">;

/** Start the Trial an approval gives, when the Student may have one. */
async function trialFor(
  tx: Transaction,
  student: string,
  decision: LinkDecision,
): Promise<TrialOutcome> {
  const terms = await trialTerms(tx);
  const started = await startTrial(tx, {
    studentId: student,
    tierRank: terms.tierRank,
    days: terms.days,
    at: decision.at,
    consultancyLinkId: decision.linkId,
  });
  if (started.ok)
    return {
      trial: { tierName: terms.tierName, days: terms.days, endsAt: started.endsAt },
      noTrial: null,
    };
  return { trial: null, noTrial: started.why === "paying" ? "paying" : "had" };
}

function approvedWhat(consultancy: string, outcome: TrialOutcome): string {
  const what = `Approved the Consultancy Link to ${consultancy}`;
  if (outcome.trial !== null)
    return `${what}: a ${String(outcome.trial.days)}-day ${outcome.trial.tierName} Trial started`;
  const why = outcome.noTrial === "paying" ? "the Student is paying" : "the Student has had one";
  return `${what}, without a Trial: ${why}`;
}

function approvedText(consultancy: string, outcome: TrialOutcome): string {
  const linked = `You are linked to ${consultancy}.`;
  if (outcome.trial === null) return linked;
  const { days, tierName, endsAt } = outcome.trial;
  return `${linked} Your ${String(days)}-day ${tierName} Trial has started. It ends on ${dateWords(endsAt)}.`;
}

/** Approve a waiting link (stories 20, 26, 31 and 200). */
export async function approveLink(
  db: Executor,
  decision: LinkDecision,
): Promise<ApproveLinkResult> {
  if (!idSchema.safeParse(decision.linkId).success) return NOT_FOUND;
  return db.transaction(async (tx) => {
    const found = await lockWaiting(tx, decision.linkId);
    if ("ok" in found) return found;
    await markDecided(tx, { ...decision, state: "approved", reason: null });
    const outcome = await trialFor(tx, found.studentId, decision);
    const what = approvedWhat(found.consultancy, outcome);
    await recordAdminAction(tx, {
      adminId: decision.adminId,
      subject: "link",
      subjectId: decision.linkId,
      what,
      at: decision.at,
    });
    const text = approvedText(found.consultancy, outcome);
    await notify(
      tx,
      found.studentId,
      { kind: "link", title: "Your Consultancy link was approved", text, link: SETTINGS_PAGE },
      decision.at,
    );
    return { ok: true, consultancy: found.consultancy, ...outcome };
  });
}

/** Reject a waiting link with a reason the Student reads in Settings (stories 30 and 201). */
export async function rejectLink(
  db: Executor,
  decision: LinkDecision & { readonly reason: unknown },
): Promise<RejectLinkResult> {
  const checked = rejectLinkForm.check({ linkId: decision.linkId, reason: decision.reason });
  if (!checked.ok)
    return idSchema.safeParse(decision.linkId).success
      ? { ok: false, reason: "invalid" }
      : NOT_FOUND;
  const { reason } = checked.data;
  return db.transaction(async (tx) => {
    const found = await lockWaiting(tx, decision.linkId);
    if ("ok" in found) return found;
    await markDecided(tx, { ...decision, state: "rejected", reason });
    const what = `Rejected the Consultancy Link to ${found.consultancy}`;
    await recordAdminAction(tx, {
      adminId: decision.adminId,
      subject: "link",
      subjectId: decision.linkId,
      what,
      reason,
      at: decision.at,
    });
    const text = `Your link to ${found.consultancy} was not approved. Open Settings to see why.`;
    await notify(
      tx,
      found.studentId,
      { kind: "link", title: "Your Consultancy link was not approved", text, link: SETTINGS_PAGE },
      decision.at,
    );
    return { ok: true, consultancy: found.consultancy };
  });
}

/** A link waiting for an Admin (story 199). */
export type WaitingLink = {
  readonly linkId: string;
  readonly studentId: string;
  readonly consultancy: string;
  /** The Consultancy's code is still on (a link may wait while it was switched off). */
  readonly codeActive: boolean;
  readonly partnerCode: string;
  readonly askedAt: Date;
};

/** Every waiting link, oldest first (story 199). */
export async function waitingLinks(db: Executor): Promise<readonly WaitingLink[]> {
  const rows = await db
    .select({
      link: consultancyLinks,
      consultancy: consultancies.name,
      codeActive: consultancies.codeActive,
    })
    .from(consultancyLinks)
    .innerJoin(consultancies, eq(consultancies.id, consultancyLinks.consultancyId))
    .where(eq(consultancyLinks.state, "waiting"))
    .orderBy(asc(consultancyLinks.askedAt), asc(consultancyLinks.id));
  return rows.map(({ link, consultancy, codeActive }) => ({
    linkId: link.id,
    studentId: link.studentId,
    consultancy,
    codeActive,
    partnerCode: link.codeEntered,
    askedAt: link.askedAt,
  }));
}

/** How many links wait, for the admin menu (story 199). */
export async function waitingLinkCount(db: Executor): Promise<number> {
  return db.$count(consultancyLinks, eq(consultancyLinks.state, "waiting"));
}

/** A decided link (story 202). */
export type DecidedLink = {
  readonly linkId: string;
  readonly studentId: string;
  readonly consultancy: string;
  readonly state: "approved" | "rejected";
  readonly decidedBy: string | null;
  readonly decidedAt: Date | null;
  readonly reason: string | null;
};

const DECIDED_SHOWN = 100;

/** The latest decided links, newest decision first (story 202). */
export async function decidedLinks(db: Executor): Promise<readonly DecidedLink[]> {
  const rows = await db
    .select({ link: consultancyLinks, consultancy: consultancies.name })
    .from(consultancyLinks)
    .innerJoin(consultancies, eq(consultancies.id, consultancyLinks.consultancyId))
    .where(inArray(consultancyLinks.state, ["approved", "rejected"]))
    .orderBy(desc(consultancyLinks.decidedAt), desc(consultancyLinks.id))
    .limit(DECIDED_SHOWN);
  return rows.flatMap(({ link, consultancy }) =>
    link.state === "waiting"
      ? []
      : [
          {
            linkId: link.id,
            studentId: link.studentId,
            consultancy,
            state: link.state,
            decidedBy: link.decidedBy,
            decidedAt: link.decidedAt,
            reason: link.reason,
          },
        ],
  );
}

export type LinkFigures = {
  readonly waiting: number;
  readonly linkedStudentIds: readonly string[];
};

/** Each Consultancy's waiting links and linked Students (story 196). */
export async function linkFigures(db: Executor): Promise<ReadonlyMap<string, LinkFigures>> {
  const rows = await db
    .select({
      id: consultancyLinks.consultancyId,
      state: consultancyLinks.state,
      studentId: consultancyLinks.studentId,
    })
    .from(consultancyLinks)
    .where(and(inArray(consultancyLinks.state, ["waiting", "approved"])))
    .orderBy(asc(consultancyLinks.askedAt));
  const figures = new Map<string, { waiting: number; linkedStudentIds: string[] }>();
  for (const row of rows) {
    const entry = figures.get(row.id) ?? { waiting: 0, linkedStudentIds: [] };
    if (row.state === "waiting") entry.waiting += 1;
    else entry.linkedStudentIds.push(row.studentId);
    figures.set(row.id, entry);
  }
  return figures;
}
