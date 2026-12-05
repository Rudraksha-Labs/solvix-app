import "server-only";

import { getDatabase, type Executor } from "@/lib/db";
import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import { attemptAbout } from "@/modules/attempts";
import { publishedTest } from "@/modules/question-bank";
import type { ClaimedContext, KeptContext, SupportDeps } from "@/modules/support";

/**
 * Where the application puts Support together (ADR 0001): the database, the limit on opening
 * tickets kept in PostgreSQL (ADR 0002), and what a report's context may name, asked of the
 * Attempts module (the Student's own Attempt: its Test, version and questions) and the Question
 * Bank (a published Test, for a recording that could not be played, whose Attempt was cancelled).
 * Anything else the page claims is dropped (story 167).
 */

/** The Test and question of the Student's own Attempt; the question only when the Test has it. */
async function fromAttempt(db: Executor, studentId: string, claim: ClaimedContext) {
  const about = await attemptAbout(db, { studentId, attemptId: claim.attemptId ?? "" });
  if (about === null) return null;
  const { question } = claim;
  return {
    ...{ testId: about.testId, testVersionId: about.versionId, testTitle: about.title },
    question: question !== undefined && question <= about.questions ? question : null,
  };
}

async function fromTest(db: Executor, testId: string): Promise<KeptContext | null> {
  const held = await publishedTest(db, testId);
  if (held === null) return null;
  return { testId, testVersionId: null, testTitle: held.test.title, question: null };
}

export async function ticketContextOf(
  db: Executor,
  studentId: string,
  claim: ClaimedContext,
): Promise<KeptContext | null> {
  if (claim.attemptId !== undefined) return fromAttempt(db, studentId, claim);
  if (claim.testId !== undefined) return fromTest(db, claim.testId);
  return null;
}

export function supportDeps(): SupportDeps {
  const db = getDatabase();
  return {
    db,
    limiter: createRateLimiter(postgresRateLimitStore(db)),
    contextOf: (studentId, claim) => ticketContextOf(db, studentId, claim),
  };
}
