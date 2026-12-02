import { z } from "zod";

import type { OptionalEmail } from "./choices";
import { renderLayout, type RenderedMail } from "./layout";

/**
 * The named templates (story 258). Each is a message with its own strictly checked data; the
 * tickets that need an email add its template here (confirming an address, a reset code, a
 * Premium Request decided, a Marking ready, a Premium Period ending and ended).
 */

const MAX_NEW_TESTS = 1000;

const testMessage = z.strictObject({ template: z.literal("test"), data: z.strictObject({}) });

const newTestsMessage = z.strictObject({
  template: z.literal("new-tests"),
  data: z.strictObject({ count: z.number().int().min(1).max(MAX_NEW_TESTS) }),
});

export const mailMessageSchema = z.discriminatedUnion("template", [testMessage, newTestsMessage]);

export type MailMessage = z.output<typeof mailMessageSchema>;
export type TemplateName = MailMessage["template"];

const ALWAYS_SENT = "You get this email because you have a Solvix account.";
const SWITCHED_ON =
  "You get this email because you asked for it. To stop it, switch it off in Settings, under Emails.";

/** The optional email a template is, or null when it is always sent. */
export function optionalEmailOf(template: TemplateName): OptionalEmail | null {
  return template === "new-tests" ? "new-tests" : null;
}

function newTestsMail(count: number, appUrl: string): RenderedMail {
  const tests = count === 1 ? "1 new Test is" : `${String(count)} new Tests are`;
  return renderLayout({
    subject: "New Tests on Solvix",
    heading: "New Tests are ready",
    paragraphs: [`${tests} ready to take on Solvix.`],
    action: { label: "See the Tests", url: new URL("/tests", appUrl).toString() },
    footer: SWITCHED_ON,
  });
}

export function renderMail(message: MailMessage, appUrl: string): RenderedMail {
  switch (message.template) {
    case "test":
      return renderLayout({
        subject: "Solvix test email",
        heading: "Mail is working",
        paragraphs: [
          "This is a test email from Solvix. If you can read it, Solvix can send email.",
        ],
        footer: ALWAYS_SENT,
      });
    case "new-tests":
      return newTestsMail(message.data.count, appUrl);
  }
}
