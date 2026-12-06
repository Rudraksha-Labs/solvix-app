import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import {
  addConsultancy,
  approveLink,
  askForLink,
  listConsultancies,
  waitingLinks,
} from "@/modules/consultancies";
import { saveGoal } from "@/modules/accounts";
import { tierNames } from "@/modules/entitlements";
import { turnPremiumOn } from "@/modules/premium";

import { minutesAgo, studentOf, type DemoPeople, type SeedDeps, type StudentKey } from "./deps";

/**
 * Where the demo Students stand (ticket 45): one Consultancy with its Partner Code; one Student
 * whose link was approved, so the Trial in Settings runs; one whose link waits for an Admin;
 * and a Plus and a Max Student whose Premium an Admin turned on; and each a Goal, as set in
 * Settings. Each goes through the module a Student or Admin uses. A demo already seeded is found by its Consultancy and left as it is.
 */

export const DEMO_CONSULTANCY = {
  name: "Lakeside Study Abroad (demo)",
  contactPerson: "Rojina Adhikari",
  phone: "9800000000",
  email: "",
  note: "Made by the demo seed.",
  partnerCode: "LAKESIDE26",
};

/** Whether the demo is already there: its Consultancy exists. */
export async function demoSeeded(deps: SeedDeps): Promise<boolean> {
  const all = await listConsultancies(deps.db);
  return all.some((consultancy) => consultancy.partnerCode === DEMO_CONSULTANCY.partnerCode);
}

async function linkAsked(deps: SeedDeps, studentId: string): Promise<void> {
  const limiter = createRateLimiter(memoryRateLimitStore());
  const code = { code: DEMO_CONSULTANCY.partnerCode };
  const asked = await askForLink({ db: deps.db, limiter }, studentId, code, { address: "seed" });
  if (!asked.ok) throw new Error(`A demo Partner Code was refused: ${asked.reason}.`);
}

/** The Trial Student's link, approved by the Admin: the Trial in Settings starts. */
async function approved(deps: SeedDeps, people: DemoPeople, studentId: string): Promise<void> {
  const waiting = await waitingLinks(deps.db);
  const link = waiting.find((one) => one.studentId === studentId);
  if (link === undefined) throw new Error("The demo Trial's link is missing.");
  const decided = await approveLink(deps.db, {
    linkId: link.linkId,
    adminId: people.adminId,
    at: deps.now(),
  });
  if (!decided.ok) throw new Error("The demo Trial's link was not approved.");
}

async function premium(deps: SeedDeps, people: DemoPeople, key: StudentKey, rank: 1 | 2) {
  const turned = await turnPremiumOn(
    { db: deps.db, tierNames: () => tierNames(deps.db) },
    {
      studentId: studentOf(people, key),
      adminId: people.adminId,
      at: minutesAgo(deps, 24 * 60),
      tierRank: rank,
      months: 1,
      note: "Paid at the office (demo).",
    },
  );
  if (!turned.ok) throw new Error(`Premium was not turned on for the demo ${key} Student.`);
}

const GOALS = ["6.5", "7.0", "7.5", "6.0", "6.5"];

/** Every demo Student's Goal: a band, and no exam date (a date would soon be in the past). */
async function goals(deps: SeedDeps, people: DemoPeople): Promise<void> {
  const ids = [...people.students.values()];
  for (const [index, id] of ids.entries()) {
    const goal = { targetBand: GOALS[index] ?? "6.5", examDate: "" };
    const saved = await saveGoal(deps.db, id, goal);
    if (!saved.ok) throw new Error("A demo Student's Goal was not saved.");
  }
}

/** The Consultancy, the two links, the Trial, the two Premium Periods and the Goals. */
export async function demoStanding(deps: SeedDeps, people: DemoPeople): Promise<void> {
  const added = await addConsultancy(deps.db, people.adminId, DEMO_CONSULTANCY);
  if (!added.ok) throw new Error("The demo Consultancy was not added.");
  await linkAsked(deps, studentOf(people, "trial"));
  await approved(deps, people, studentOf(people, "trial"));
  await linkAsked(deps, studentOf(people, "waiting"));
  await premium(deps, people, "plus", 1);
  await premium(deps, people, "max", 2);
  await goals(deps, people);
  deps.logger.info("seed: standing ready", { consultancies: 1, premium: 2, trials: 1 });
}
