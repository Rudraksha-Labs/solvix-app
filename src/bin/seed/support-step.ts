import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { attemptAbout } from "@/modules/attempts";
import {
  changeTicketStatus,
  openTicket,
  type StatusChange,
  type SupportDeps,
} from "@/modules/support";

import { minutesAgo, studentOf, type DemoPeople, type SeedDeps } from "./deps";

/**
 * The demo's support tickets (ticket 45): three reported by the Basic Student with "Report a
 * problem", through Support as the Student's are; the Admin then takes one up (In progress) and
 * resolves another with a note, so the Support page shows Open, In progress and Resolved.
 */

const BROWSER = "Chrome on Android";

const REPORTS = [
  {
    subject: "account",
    text: "I did not get the email with my code the first time. It came after I pressed send again.",
    page: "/settings",
  },
  {
    subject: "test",
    text: "The timer on my phone looked one minute behind the computer's timer for the same test.",
    page: "/tests",
  },
  {
    subject: "other",
    text: "Could the Tests page remember the Module I chose last time? I always open Reading.",
    page: "/tests",
  },
] as const;

function supportDeps(deps: SeedDeps): SupportDeps {
  return {
    db: deps.db,
    limiter: createRateLimiter(memoryRateLimitStore()),
    contextOf: async (studentId, claim) => {
      const about = await attemptAbout(deps.db, { studentId, attemptId: claim.attemptId ?? "" });
      if (about === null) return null;
      return {
        testId: about.testId,
        testVersionId: about.versionId,
        testTitle: about.title,
        question: null,
      };
    },
  };
}

async function reported(deps: SeedDeps, studentId: string, index: number): Promise<string> {
  const report = REPORTS[index] ?? REPORTS[0];
  const opened = await openTicket(supportDeps(deps), {
    studentId,
    entry: {
      subject: report.subject,
      text: report.text,
      context: { page: report.page, browser: BROWSER, width: 390 },
    },
    address: "seed",
    at: minutesAgo(deps, 60 - index * 10),
  });
  if (!opened.ok) throw new Error(`A demo support ticket was not opened: ${opened.reason}.`);
  return opened.ticketId;
}

const NOTE = "We sent the code again and checked the mail service. It arrives at once now.";

/** The Admin takes up the second ticket and resolves the first with a note. */
async function answered(deps: SeedDeps, adminId: string, ids: readonly string[]): Promise<void> {
  const changes = [
    { ticketId: ids[1] ?? "", change: { to: "in-progress" } },
    { ticketId: ids[0] ?? "", change: { to: "resolved", note: NOTE } },
  ] satisfies { ticketId: string; change: StatusChange }[];
  for (const change of changes) {
    const done = await changeTicketStatus(
      deps.db,
      { id: adminId, role: "admin" },
      change,
      deps.now(),
    );
    if (!done.ok) throw new Error("A demo support ticket's status was not changed.");
  }
}

export async function demoSupport(deps: SeedDeps, people: DemoPeople): Promise<void> {
  const student = studentOf(people, "basic");
  const ids: string[] = [];
  for (const index of REPORTS.keys()) ids.push(await reported(deps, student, index));
  await answered(deps, people.adminId, ids);
  deps.logger.info("seed: support ready", { tickets: ids.length });
}
