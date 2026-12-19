import { createTransport, type SendMailOptions } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

import type { MailTransport } from "./transport";

/** The SMTP adapter of the mail port, from the deploy values (TRD: the mail account). */

export type SmtpServer = {
  readonly host: string;
  readonly port: number;
  readonly user?: string;
  readonly password?: string;
};

/** Solvix's sending address, and where a reply goes: Support's mailbox (decision 226). */
export type MailAddresses = { readonly from: string; readonly replyTo: string };

export type SmtpConfig = SmtpServer & MailAddresses;

type Sender = { readonly sendMail: (message: SendMailOptions) => Promise<unknown> };

const IMPLICIT_TLS_PORT = 465;

export function smtpOptions(server: SmtpServer): SMTPTransport.Options {
  const secure = server.port === IMPLICIT_TLS_PORT;
  const options = { host: server.host, port: server.port, secure };
  if (server.user === undefined || server.password === undefined)
    return { ...options, requireTLS: false };
  return { ...options, requireTLS: !secure, auth: { user: server.user, pass: server.password } };
}

/** A mail port that hands each mail to this sender, from Solvix's address, replies to Support. */
export function transportFrom(sender: Sender, addresses: MailAddresses): MailTransport {
  return {
    send: async (mail) => {
      await sender.sendMail({
        from: { name: "Solvix", address: addresses.from },
        replyTo: { name: "Solvix Support", address: addresses.replyTo },
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
    },
  };
}

export function smtpTransport(config: SmtpConfig): MailTransport {
  return transportFrom(createTransport(smtpOptions(config)), config);
}
