import "server-only";

import { getDatabase, type Database } from "@/lib/db";
import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import { activeAdminEmails, emailChoicesFrom, studentsByIds } from "@/modules/accounts";
import { requestTerms, tierNames } from "@/modules/entitlements";
import type { Uploader } from "@/modules/files";
import { sendMail, type MailRequest } from "@/modules/mail";
import type { DecideDeps, PremiumAdminDeps, SendRequestDeps } from "@/modules/premium";

import { appQueue, currentUser } from "./accounts";

/**
 * Where the application puts Premium together (ADR 0001, 0003 and 0007): the database, the terms
 * and the Tiers' names from Entitlements, addresses from Accounts, and the mail queue.
 */

function queueMail(db: Database) {
  return async (request: MailRequest, correlationId: string): Promise<unknown> => {
    const deps = {
      db,
      queue: await appQueue(),
      choices: emailChoicesFrom(db),
      now: () => new Date(),
    };
    return sendMail(deps, request, correlationId);
  };
}

export function sendRequestDeps(): SendRequestDeps {
  const db = getDatabase();
  return {
    db,
    limiter: createRateLimiter(postgresRateLimitStore(db)),
    terms: (studentId, choice, at) => requestTerms(db, studentId, choice, at),
    adminEmails: () => activeAdminEmails(db),
    sendMail: queueMail(db),
  };
}

/** An Admin changing a Student's Premium (ticket 38): the Tiers' names from Settings. */
export function premiumAdminDeps(): PremiumAdminDeps {
  const db = getDatabase();
  return { db, tierNames: () => tierNames(db) };
}

/** An Admin deciding a Premium Request (ticket 38): the Student is emailed at their address. */
export function decideDeps(): DecideDeps {
  const db = getDatabase();
  return {
    ...premiumAdminDeps(),
    studentEmail: async (studentId) => (await studentsByIds(db, [studentId]))[0]?.email ?? null,
    sendMail: queueMail(db),
  };
}

/** The logged-in Student, as an uploader of their own proof; null for anyone else. */
export async function studentForRoute(): Promise<Uploader | null> {
  const user = await currentUser();
  return user?.role === "student" ? { userId: user.id, role: "student" } : null;
}

/** The logged-in Student or Admin, as a reader of a proof; null for a visitor. */
export async function readerForRoute(): Promise<Uploader | null> {
  const user = await currentUser();
  if (user === null) return null;
  return { userId: user.id, role: user.role };
}
