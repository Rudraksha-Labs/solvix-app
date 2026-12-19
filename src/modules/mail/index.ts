/**
 * The Mail module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Templates and sending through the queue, honouring email choices.
 *
 * Interface, in words: Send this template to this address. The worker runs the send-mail job,
 * which renders the template in the shared layout and hands it to the mail port (SMTP, or a fake
 * in tests), retrying with growing waits and then recording the mail as failed.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { OPTIONAL_EMAILS, OPTIONAL_EMAILS_OFF } from "./choices";
export type { EmailChoices, OptionalEmail } from "./choices";
export { MAIL_MAX_TRIES, SEND_MAIL, sendMailJob } from "./job";
export type { MailWorkerDeps } from "./job";
export { mailRecord } from "./records";
export type { MailRecord, MailState } from "./records";
export { InvalidMailRequest, parseMailRequest, sendMail } from "./send";
export type { MailRequest, MailSenderDeps, SendOutcome } from "./send";
export { smtpOptions, smtpTransport, transportFrom } from "./smtp";
export type { MailAddresses, SmtpConfig, SmtpServer } from "./smtp";
export type { MailMessage, TemplateName } from "./templates";
export type { MailTransport, OutgoingMail } from "./transport";
