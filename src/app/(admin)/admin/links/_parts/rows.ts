import "server-only";

import type { Executor } from "@/lib/db";
import { adminNamesByIds, studentsByIds, type StudentSummary } from "@/modules/accounts";
import { decidedLinks, waitingLinks, type WaitingLink } from "@/modules/consultancies";
import { studentTier, tierNames, trialTerms, type TrialTerms } from "@/modules/entitlements";
import { trialEligibility, trialsFromLinks } from "@/modules/premium";

import type { ApprovalOffer, DecidedRow, WaitingRow } from "./words";

/**
 * The Consultancy links page's rows (stories 199 to 202), put together from the modules that own
 * them (each reads only its own tables): the links from Consultancies, the Students' and Admins'
 * names from Accounts, what approving gives from Premium and Entitlements.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

async function peopleOf(db: Executor, ids: readonly string[]) {
  return new Map((await studentsByIds(db, ids)).map((person) => [person.id, person]));
}

/** What approving now would give this Student: the Trial, or why none (story 31). */
async function offerFor(
  db: Executor,
  studentId: string,
  terms: TrialTerms,
  now: Date,
): Promise<ApprovalOffer> {
  const eligibility = await trialEligibility(db, studentId, now);
  if (eligibility.eligible)
    return { kind: "trial", ...terms, endsAt: new Date(now.getTime() + terms.days * DAY_MS) };
  if (eligibility.why === "had") return { kind: "had" };
  return { kind: "paying", tierName: (await studentTier(db, studentId, now)).name };
}

function waitingRow(
  link: WaitingLink,
  person: StudentSummary | undefined,
  offer: ApprovalOffer,
): WaitingRow {
  return {
    linkId: link.linkId,
    name: person?.name ?? "A Student",
    email: person?.email ?? "",
    joinedAt: person?.joinedAt ?? null,
    consultancy: link.consultancy,
    codeActive: link.codeActive,
    partnerCode: link.partnerCode,
    askedAt: link.askedAt,
    offer,
  };
}

/** The links waiting for an Admin, oldest first, with what approving each would give. */
export async function waitingRows(
  db: Executor,
  now: Date,
): Promise<{ rows: readonly WaitingRow[]; terms: TrialTerms }> {
  const [links, terms] = await Promise.all([waitingLinks(db), trialTerms(db)]);
  const people = await peopleOf(
    db,
    links.map((link) => link.studentId),
  );
  const offers = await Promise.all(links.map((link) => offerFor(db, link.studentId, terms, now)));
  const rows = links.map((link, index) =>
    waitingRow(link, people.get(link.studentId), offers[index] ?? { kind: "had" }),
  );
  return { rows, terms };
}

/** The decided links, newest first, with who decided and the Trial each approval gave. */
export async function decidedRows(db: Executor): Promise<readonly DecidedRow[]> {
  const links = await decidedLinks(db);
  const [people, admins, trials, names] = await Promise.all([
    peopleOf(
      db,
      links.map((link) => link.studentId),
    ),
    adminNamesByIds(
      db,
      links.flatMap((link) => (link.decidedBy === null ? [] : [link.decidedBy])),
    ),
    trialsFromLinks(
      db,
      links.map((link) => link.linkId),
    ),
    tierNames(db),
  ]);
  return links.map((link) => {
    const trial = trials.get(link.linkId);
    return {
      linkId: link.linkId,
      name: people.get(link.studentId)?.name ?? "A Student",
      consultancy: link.consultancy,
      state: link.state,
      decidedBy: admins.get(link.decidedBy ?? "") ?? "An Admin",
      decidedAt: link.decidedAt,
      reason: link.reason,
      trial:
        trial === undefined
          ? null
          : {
              tierName: names[trial.tierRank],
              days: Math.round((trial.endsAt.getTime() - trial.startsAt.getTime()) / DAY_MS),
            },
    };
  });
}
