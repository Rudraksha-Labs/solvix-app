/** The mail port: the worker hands it one finished mail. SMTP in production, a fake in tests. */
export type OutgoingMail = {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
};

export type MailTransport = {
  /** Sends the mail, or throws when the mail server refuses it or cannot be reached. */
  readonly send: (mail: OutgoingMail) => Promise<void>;
};
