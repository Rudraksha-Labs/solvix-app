import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { isUniqueViolation, type Executor } from "@/lib/db";
import { isPartnerCodeShape, partnerCodeEntry } from "@/lib/forms/consultancies";
import { checkTries, type RateLimiter, type Trier } from "@/lib/rate-limit";
import { tierNames } from "@/modules/entitlements";
import { notify } from "@/modules/notifications";

import { CONSULTANCY_LIMITS } from "./limits";
import { consultancies, consultancyLinks } from "./tables";

/**
 * A Student asking to be linked to a Consultancy with its Partner Code (stories 3, 4 and 19), in
 * the pop-up or in Settings. The code is checked at once: a code that exists and is on leaves a
 * Consultancy Link waiting for an Admin (ticket 15 approves it); anything else is "unknown",
 * whatever its shape, so nothing tells a guesser more. Every try counts towards the limits.
 */

export type AskForLinkDeps = { readonly db: Executor; readonly limiter: RateLimiter };

export type AskForLinkResult =
  | { readonly ok: true; readonly consultancy: string }
  | { readonly ok: false; readonly reason: "invalid" | "unknown" | "already" }
  | { readonly ok: false; readonly reason: "slow-down"; readonly retryAfterSeconds: number };

/** A Student's Consultancy Link as Settings shows it: the open one, else the last rejected. */
export type StudentLink = {
  readonly state: "waiting" | "approved" | "rejected";
  readonly consultancy: string;
  readonly partnerCode: string;
  readonly askedAt: Date;
  readonly decidedAt: Date | null;
  /** The Admin who decided it (ticket 40), or null while it waits. */
  readonly decidedBy: string | null;
  readonly reason: string | null;
};

const INVALID = { ok: false, reason: "invalid" } as const;
const UNKNOWN = { ok: false, reason: "unknown" } as const;
const ALREADY = { ok: false, reason: "already" } as const;
const OPEN_STATES = ["waiting", "approved"] as const;

const idSchema = z.uuid();

/** The Consultancy whose code this is, if the code is on. */
async function consultancyByCode(db: Executor, code: string) {
  if (!isPartnerCodeShape(code)) return null;
  const [row] = await db
    .select({ id: consultancies.id, name: consultancies.name })
    .from(consultancies)
    .where(and(eq(consultancies.partnerCode, code), eq(consultancies.codeActive, true)));
  return row ?? null;
}

async function hasOpenLink(db: Executor, studentId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: consultancyLinks.id })
    .from(consultancyLinks)
    .where(
      and(
        eq(consultancyLinks.studentId, studentId),
        inArray(consultancyLinks.state, [...OPEN_STATES]),
      ),
    );
  return row !== undefined;
}

/** The Student's news that the link was sent (story 25), with the free Tier's name from Settings. */
async function sentNews(db: Executor, consultancy: string) {
  const [free] = await tierNames(db);
  return {
    kind: "link",
    title: "Your Partner Code was sent for approval",
    text: `An Admin will check your link to ${consultancy}. You can use Solvix on ${free} meanwhile.`,
    link: "/settings/consultancy",
  } as const;
}

/**
 * Write the waiting link and tell the Student, together; a second open link (two requests at
 * once) is refused by the database.
 */
async function insertLink(
  db: Executor,
  row: typeof consultancyLinks.$inferInsert,
  consultancy: string,
) {
  try {
    const news = await sentNews(db, consultancy);
    await db.transaction(async (tx) => {
      await tx.insert(consultancyLinks).values(row);
      await notify(tx, row.studentId, news);
    });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

/** Enter a Partner Code (story 4): checked at once, and the link left waiting for an Admin. */
export async function askForLink(
  deps: AskForLinkDeps,
  studentId: string,
  input: unknown,
  trier: Pick<Trier, "address">,
): Promise<AskForLinkResult> {
  const checked = partnerCodeEntry.check(input);
  if (!checked.ok || !idSchema.safeParse(studentId).success) return INVALID;
  const tries = await checkTries(deps.limiter, CONSULTANCY_LIMITS.partnerCode, {
    address: trier.address,
    account: studentId,
  });
  if (!tries.allowed)
    return { ok: false, reason: "slow-down", retryAfterSeconds: tries.retryAfterSeconds };
  const found = await consultancyByCode(deps.db, checked.data.code);
  if (found === null) return UNKNOWN;
  if (await hasOpenLink(deps.db, studentId)) return ALREADY;
  const link = { studentId, consultancyId: found.id, codeEntered: checked.data.code };
  return (await insertLink(deps.db, link, found.name))
    ? { ok: true, consultancy: found.name }
    : ALREADY;
}

/** A Student's link for Settings (story 19): open first, else the latest rejected; or none. */
export async function studentLink(db: Executor, studentId: string): Promise<StudentLink | null> {
  if (!idSchema.safeParse(studentId).success) return null;
  const rows = await db
    .select({ link: consultancyLinks, consultancy: consultancies.name })
    .from(consultancyLinks)
    .innerJoin(consultancies, eq(consultancies.id, consultancyLinks.consultancyId))
    .where(eq(consultancyLinks.studentId, studentId))
    .orderBy(desc(consultancyLinks.askedAt));
  const chosen = rows.find((row) => row.link.state !== "rejected") ?? rows[0];
  if (chosen === undefined) return null;
  const { link } = chosen;
  return {
    state: link.state,
    consultancy: chosen.consultancy,
    partnerCode: link.codeEntered,
    askedAt: link.askedAt,
    decidedAt: link.decidedAt,
    decidedBy: link.decidedBy,
    reason: link.reason,
  };
}
