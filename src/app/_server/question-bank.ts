import "server-only";

import { sendJob } from "@/lib/jobs";
import { NEW_TESTS_MAIL } from "@/modules/question-bank";

import { appQueue } from "./accounts";

/**
 * Where the application puts the Question Bank together (ADR 0001): after a Test's first
 * publishing, the email that new Tests are ready is queued for the worker (ADR 0008), so the
 * Admin's request returns at once.
 */
export async function queueNewTestsMail(correlationId: string): Promise<void> {
  await sendJob(await appQueue(), NEW_TESTS_MAIL, { count: 1 }, correlationId);
}
