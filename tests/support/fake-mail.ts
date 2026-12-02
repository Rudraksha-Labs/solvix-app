import type { MailTransport, OutgoingMail } from "@/modules/mail";

/**
 * The fake mail port (spec, Testing Decisions): keeps every mail it is given instead of sending
 * it, and can be told to fail its next sends. No test sends real mail.
 */
export type FakeMail = {
  readonly transport: MailTransport;
  readonly sent: () => readonly OutgoingMail[];
  /** The next `times` sends fail as an SMTP server would, with the address in the error. */
  readonly failNext: (times: number) => void;
};

export function fakeMail(): FakeMail {
  const sent: OutgoingMail[] = [];
  let failures = 0;
  return {
    transport: {
      send: (mail) => {
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error(`550 mailbox ${mail.to} unavailable`));
        }
        sent.push(mail);
        return Promise.resolve();
      },
    },
    sent: () => sent,
    failNext: (times) => {
      failures = times;
    },
  };
}
