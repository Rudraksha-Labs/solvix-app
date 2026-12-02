import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobContext, type JobDefinition } from "@/lib/entry";
import { errorFields, type Logger } from "@/lib/logger";

import { finish, startTry } from "./records";
import { mailMessageSchema, renderMail } from "./templates";
import type { MailTransport } from "./transport";

/** A mail is tried this many times, each wait twice the one before, then recorded as failed. */
export const MAIL_MAX_TRIES = 5;
const FIRST_WAIT_SECONDS = 60;

const sendMailSchema = z.strictObject({ mailId: z.uuid(), message: mailMessageSchema });

const SEND_MAIL_SPEC = {
  name: "send-mail",
  schema: sendMailSchema,
  // The queue's own retries are one more than the tries, so the mail record always decides.
  retry: { limit: MAIL_MAX_TRIES, delaySeconds: FIRST_WAIT_SECONDS },
};

/** The send-mail job as the sending side sees it. */
export const SEND_MAIL = defineQueueable(SEND_MAIL_SPEC);

export type MailWorkerDeps = {
  readonly db: Database;
  readonly transport: MailTransport;
  /** The site's address, for the links in a mail. */
  readonly appUrl: string;
  readonly now: () => Date;
};

type SendMailData = z.output<typeof sendMailSchema>;
type TryFields = { readonly job: string; readonly mailId: string; readonly template: string };

/** Thrown so the queue tries again later; it says nothing about the address or the server. */
class MailNotSent extends Error {
  constructor() {
    super("The mail could not be sent; it will be tried again.");
    this.name = "MailNotSent";
  }
}

async function failedTry(
  deps: MailWorkerDeps,
  fields: TryFields & { readonly tries: number },
  error: unknown,
  logger: Logger,
): Promise<void> {
  if (fields.tries < MAIL_MAX_TRIES) {
    logger.warn("mail not sent, will try again", { ...fields, ...errorFields(error) });
    throw new MailNotSent();
  }
  await finish(deps.db, fields.mailId, { state: "failed", now: deps.now() });
  logger.error("mail recorded as failed", { ...fields, ...errorFields(error) });
}

async function deliver(
  deps: MailWorkerDeps,
  data: SendMailData,
  context: JobContext,
): Promise<void> {
  const fields = { job: SEND_MAIL.name, mailId: data.mailId, template: data.message.template };
  const attempt = await startTry(deps.db, data.mailId, deps.now());
  if (attempt === null) {
    context.logger.info("mail already handled", fields);
    return;
  }
  try {
    await deps.transport.send({ to: attempt.to, ...renderMail(data.message, deps.appUrl) });
  } catch (error) {
    await failedTry(deps, { ...fields, tries: attempt.tries }, error, context.logger);
    return;
  }
  await finish(deps.db, data.mailId, { state: "sent", now: deps.now() });
  context.logger.info("mail sent", { ...fields, tries: attempt.tries });
}

/** The send-mail job as the worker runs it. */
export function sendMailJob(deps: MailWorkerDeps): JobDefinition<typeof sendMailSchema> {
  return defineJob({ ...SEND_MAIL_SPEC, handler: (data, context) => deliver(deps, data, context) });
}
