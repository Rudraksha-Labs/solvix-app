import "server-only";

import { getDatabase } from "@/lib/db";
import { studentLink } from "@/modules/consultancies";
import { studentTier, tierNames, trialView, type TrialView } from "@/modules/entitlements";

import { endedLine } from "../_components/trial-words";
import type { RunningTrial } from "./trial-card";

/**
 * What Home shows about the Consultancy Link and the Trial (stories 25, 27 and 29), decided on
 * the server: the quiet line while a link waits (not for a Student who pays), the Trial while it
 * runs, or once the line saying it ended.
 */
export type HomeTrial = {
  readonly waitingFor: string | null;
  readonly running: { readonly trial: RunningTrial; readonly consultancy: string | null } | null;
  readonly ended: string | null;
};

/** The Consultancy a waiting link is for, when the Student is on the free Tier. */
async function waitingFor(studentId: string, at: Date): Promise<string | null> {
  const db = getDatabase();
  const [link, tier] = await Promise.all([
    studentLink(db, studentId),
    studentTier(db, studentId, at),
  ]);
  return link?.state === "waiting" && tier.rank === 0 ? link.consultancy : null;
}

async function runningWith(
  studentId: string,
  view: TrialView | null,
): Promise<HomeTrial["running"]> {
  if (view?.state !== "running") return null;
  const link = await studentLink(getDatabase(), studentId);
  return { trial: view, consultancy: link?.state === "approved" ? link.consultancy : null };
}

export async function homeTrial(studentId: string, at: Date): Promise<HomeTrial> {
  const db = getDatabase();
  const [view, names, waiting] = await Promise.all([
    trialView(db, studentId, at),
    tierNames(db),
    waitingFor(studentId, at),
  ]);
  return {
    waitingFor: waiting,
    running: await runningWith(studentId, view),
    ended: view?.state === "ended" ? endedLine(view, names[0]) : null,
  };
}
