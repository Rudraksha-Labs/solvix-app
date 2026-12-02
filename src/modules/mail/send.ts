import { z } from "zod";

import type { Database } from "@/lib/db";
import { parseStrict } from "@/lib/entry";
import { sendJob, type Queue } from "@/lib/jobs";

import type { EmailChoices } from "./choices";
import { SEND_MAIL } from "./job";
import { createRecord } from "./records";
import { mailMessageSchema, optionalEmailOf } from "./templates";

const MAX_ADDRESS_LENGTH = 254;

const mailRequestSchema = z.strictObject({
  to: z.email().max(MAX_ADDRESS_LENGTH),
  /** The Student the mail is for; needed to ask about an optional email. */
  studentId: z.uuid().optional(),
  message: mailMessageSchema,
});

export type MailRequest = z.output<typeof mailRequestSchema>;

export type MailSenderDeps = {
  readonly db: Database;
  readonly queue: Queue;
  readonly choices: EmailChoices;
  readonly now: () => Date;
};

export type SendOutcome =
  { readonly state: "queued"; readonly mailId: string } | { readonly state: "not-wanted" };

/** A request that is not well formed; it never repeats what it was given. */
export class InvalidMailRequest extends Error {
  constructor() {
    super("The mail request is not valid.");
    this.name = "InvalidMailRequest";
  }
}

/** Check a mail request that comes from outside the code. */
export function parseMailRequest(raw: unknown): MailRequest {
  const parsed = parseStrict(mailRequestSchema, raw);
  if (!parsed.ok) throw new InvalidMailRequest();
  return parsed.data;
}

async function wanted(choices: EmailChoices, request: MailRequest): Promise<boolean> {
  const optional = optionalEmailOf(request.message.template);
  if (optional === null) return true;
  if (request.studentId === undefined) return false;
  return choices.wantsEmail(request.studentId, optional);
}

/**
 * Send this template to this address (TRD, Mail): recorded as waiting and handed to the worker
 * through the queue, so the request returns at once. An optional email the Student has not
 * turned on is not sent.
 */
export async function sendMail(
  deps: MailSenderDeps,
  request: MailRequest,
  correlationId: string,
): Promise<SendOutcome> {
  const checked = parseMailRequest(request);
  if (!(await wanted(deps.choices, checked))) return { state: "not-wanted" };
  const mail = { template: checked.message.template, to: checked.to };
  const mailId = await createRecord(deps.db, mail, deps.now());
  await sendJob(deps.queue, SEND_MAIL, { mailId, message: checked.message }, correlationId);
  return { state: "queued", mailId };
}
