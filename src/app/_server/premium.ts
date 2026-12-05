import "server-only";

import { getDatabase } from "@/lib/db";
import { activeAdminEmails, emailChoicesFrom } from "@/modules/accounts";
import { requestTerms } from "@/modules/entitlements";
import type { Uploader } from "@/modules/files";
import { sendMail } from "@/modules/mail";
import type { SendRequestDeps } from "@/modules/premium";

import { appQueue, currentUser } from "./accounts";

/**
 * Where the application puts Premium Requests together (ADR 0001, 0003 and 0007): the database,
 * the terms from Entitlements, every active Admin's address from Accounts, and the mail queue.
 */
export function sendRequestDeps(): SendRequestDeps {
  const db = getDatabase();
  return {
    db,
    terms: (studentId, choice, at) => requestTerms(db, studentId, choice, at),
    adminEmails: () => activeAdminEmails(db),
    sendMail: async (request, correlationId) => {
      const deps = {
        db,
        queue: await appQueue(),
        choices: emailChoicesFrom(db),
        now: () => new Date(),
      };
      return sendMail(deps, request, correlationId);
    },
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
