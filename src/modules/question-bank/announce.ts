import { z } from "zod";

import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";

/**
 * The email that new Tests are ready (stories 23 and 258; decision 112): queued once when a Test
 * is first published, and run by the worker, which hands one mail per Student who switched the
 * email on to the Mail module. The Mail module asks again before sending. No address is logged.
 */

const MAX_NEW_TESTS = 1000;

const newTestsMailSchema = z.strictObject({ count: z.int().min(1).max(MAX_NEW_TESTS) });

const NEW_TESTS_MAIL_SPEC = { name: "new-tests-mail", schema: newTestsMailSchema };

/** The job as the application queues it after publishing. */
export const NEW_TESTS_MAIL = defineQueueable(NEW_TESTS_MAIL_SPEC);

export type NewTestsMailRequest = {
  readonly to: string;
  readonly studentId: string;
  readonly message: { readonly template: "new-tests"; readonly data: { readonly count: number } };
};

export type NewTestsMailDeps = {
  /** The Students who switched the email on (Accounts). */
  readonly recipients: () => Promise<
    readonly { readonly studentId: string; readonly email: string }[]
  >;
  /** Hands one mail to the Mail module's queue. */
  readonly sendMail: (request: NewTestsMailRequest, correlationId: string) => Promise<unknown>;
};

export function newTestsMailJob(deps: NewTestsMailDeps): JobDefinition<typeof newTestsMailSchema> {
  return defineJob({
    ...NEW_TESTS_MAIL_SPEC,
    handler: async (data, context) => {
      const recipients = await deps.recipients();
      for (const recipient of recipients) {
        const message = { template: "new-tests", data: { count: data.count } } as const;
        await deps.sendMail(
          { to: recipient.email, studentId: recipient.studentId, message },
          context.correlationId,
        );
      }
      context.logger.info("new tests emails queued", { sent: recipients.length });
    },
  });
}
