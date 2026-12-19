import { z } from "zod";

import type { OptionalEmail } from "./choices";
import { renderLayout, type MailContent, type RenderedMail } from "./layout";
import {
  premiumDecidedMessage,
  premiumEndedMessage,
  premiumEndingMessage,
  premiumRequestMessage,
  premiumMailContent,
} from "./premium-mail";

/**
 * The named templates (story 258). Each is a message with its own strictly checked data; the
 * tickets that need an email add its template here (confirming an address, a reset code, a
 * Premium Request decided, a Marking ready, a Premium Period ending and ended). A code in a
 * template's data travels only in the queued job and the email; it is never logged or recorded.
 */

const MAX_NEW_TESTS = 1000;

const testMessage = z.strictObject({ template: z.literal("test"), data: z.strictObject({}) });

const newTestsMessage = z.strictObject({
  template: z.literal("new-tests"),
  data: z.strictObject({ count: z.number().int().min(1).max(MAX_NEW_TESTS) }),
});

/** A confirmation code: six digits, kept only in the queued job and the email itself. */
const confirmCodeMessage = z.strictObject({
  template: z.literal("confirm-code"),
  data: z.strictObject({ code: z.string().regex(/^\d{6}$/) }),
});

/** A password reset code (ticket 07): six digits, kept only in the queued job and the email. */
const resetCodeMessage = z.strictObject({
  template: z.literal("reset-code"),
  data: z.strictObject({ code: z.string().regex(/^\d{6}$/) }),
});

/** An invitation to be an Admin (ticket 08): a one-time code, kept only in the job and the email. */
const adminInviteMessage = z.strictObject({
  template: z.literal("admin-invite"),
  data: z.strictObject({ code: z.string().regex(/^\d{6}$/) }),
});

/** A Listening Test whose recording cannot be played (ticket 26): its title and each problem. */
const MAX_BROKEN_TESTS = 50;
const brokenTest = z.strictObject({
  title: z.string().min(1).max(200),
  problems: z.array(z.string().min(1).max(300)).min(1).max(4).readonly(),
});

const recordingsBrokenMessage = z.strictObject({
  template: z.literal("recordings-broken"),
  data: z.strictObject({ tests: z.array(brokenTest).min(1).max(MAX_BROKEN_TESTS).readonly() }),
});

/** A Writing Marking is ready (ticket 31; story 132): only the Attempt's id, for the link. */
const markingReadyMessage = z.strictObject({
  template: z.literal("marking-ready"),
  data: z.strictObject({ attemptId: z.uuid() }),
});

const alreadyRegisteredMessage = z.strictObject({
  template: z.literal("already-registered"),
  data: z.strictObject({}),
});

export const mailMessageSchema = z.discriminatedUnion("template", [
  testMessage,
  newTestsMessage,
  confirmCodeMessage,
  resetCodeMessage,
  alreadyRegisteredMessage,
  adminInviteMessage,
  recordingsBrokenMessage,
  markingReadyMessage,
  premiumRequestMessage,
  premiumDecidedMessage,
  premiumEndingMessage,
  premiumEndedMessage,
]);

export type MailMessage = z.output<typeof mailMessageSchema>;
export type TemplateName = MailMessage["template"];

const ALWAYS_SENT = "You get this email because you have a Solvix account.";
const ALWAYS_SENT_TO_ADDRESS = "You get this email because this address was typed on Solvix.";
const TO_ADMINS = "You get this email because you are an Admin of Solvix.";
const SWITCHED_ON =
  "You get this email because you asked for it. To stop it, switch it off in Settings, under Emails.";

/** The optional email a template is, or null when it is always sent. */
export function optionalEmailOf(template: TemplateName): OptionalEmail | null {
  return template === "new-tests" ? "new-tests" : null;
}

function newTestsMail(count: number, appUrl: string): MailContent {
  const tests = count === 1 ? "1 new Test is" : `${String(count)} new Tests are`;
  return {
    subject: "New Tests on Solvix",
    heading: "New Tests are ready",
    paragraphs: [`${tests} ready to take on Solvix.`],
    action: { label: "See the Tests", url: new URL("/tests", appUrl).toString() },
    footer: SWITCHED_ON,
  };
}

function confirmCodeMail(code: string): MailContent {
  return {
    subject: `Your Solvix code: ${code}`,
    heading: "Confirm your email",
    paragraphs: [
      "Type this code on the Solvix page that asked for it.",
      "The code works once and for 30 minutes. If you did not create a Solvix account, you can ignore this email.",
    ],
    code,
    footer: ALWAYS_SENT_TO_ADDRESS,
  };
}

function resetCodeMail(code: string): MailContent {
  return {
    subject: `Your Solvix password reset code: ${code}`,
    heading: "Choose a new password",
    paragraphs: [
      "Type this code on the Solvix page that asked for it, then choose a new password.",
      "The code works once and for 30 minutes. Choosing a new password logs you out everywhere else.",
      "If you did not ask to reset your password, you can ignore this email: your password has not changed.",
    ],
    code,
    footer: ALWAYS_SENT,
  };
}

function alreadyRegisteredMail(appUrl: string): MailContent {
  return {
    subject: "You already have a Solvix account",
    heading: "You already have an account",
    paragraphs: [
      "Someone tried to create a Solvix account with this email address, but this address already has a Solvix account.",
      "If it was you, log in with your password instead. If it was not you, you can ignore this email: nothing has changed.",
    ],
    action: { label: "Log in", url: new URL("/login", appUrl).toString() },
    footer: ALWAYS_SENT_TO_ADDRESS,
  };
}

function adminInviteMail(code: string, appUrl: string): MailContent {
  return {
    subject: `Your Solvix Admin invite code: ${code}`,
    heading: "Join Solvix as an Admin",
    paragraphs: [
      "An Admin of Solvix invited you to help run it. Here is your one-time code.",
      "Open the page below, type this email address and the code, then choose your own password. The code works once, for 48 hours.",
      "If you were not expecting this, you can ignore this email: nothing happens without the code.",
    ],
    action: { label: "Join Solvix", url: new URL("/join-admin", appUrl).toString() },
    code,
    footer: ALWAYS_SENT_TO_ADDRESS,
  };
}

type BrokenTest = z.output<typeof brokenTest>;

function recordingsBrokenMail(tests: readonly BrokenTest[], appUrl: string): MailContent {
  const many = tests.length > 1;
  return {
    subject: many
      ? `${String(tests.length)} Listening Tests have a recording that cannot be played`
      : "A Listening Test has a recording that cannot be played",
    heading: "A recording cannot be played",
    paragraphs: [
      "This morning's check found these Listening recordings cannot be played. Students cannot start a Test until its recordings play.",
      ...tests.map((test) => `${test.title}: ${test.problems.join("; ")}`),
    ],
    action: {
      label: "Open the Question Bank",
      url: new URL("/admin/tests?module=listening", appUrl).toString(),
    },
    footer: TO_ADMINS,
    reader: "admin",
  };
}

function markingReadyMail(attemptId: string, appUrl: string): MailContent {
  return {
    subject: "Your Writing Result is ready",
    heading: "Your Writing is marked",
    paragraphs: [
      "Your Writing Module Mock has been marked. Your Result shows an estimated band for each Criterion, each task's band and your Writing band, with what Solvix counted in your answer.",
      "A Band Score from Solvix is an estimate, not an official IELTS score.",
    ],
    action: { label: "See your Result", url: new URL(`/results/${attemptId}`, appUrl).toString() },
    footer: ALWAYS_SENT,
  };
}

export function renderMail(message: MailMessage, appUrl: string): RenderedMail {
  return renderLayout({ ...mailContent(message, appUrl), site: appUrl });
}

function mailContent(message: MailMessage, appUrl: string): MailContent {
  switch (message.template) {
    case "test":
      return {
        subject: "Solvix test email",
        heading: "Mail is working",
        paragraphs: [
          "This is a test email from Solvix. If you can read it, Solvix can send email.",
        ],
        footer: ALWAYS_SENT,
      };
    case "new-tests":
      return newTestsMail(message.data.count, appUrl);
    case "confirm-code":
      return confirmCodeMail(message.data.code);
    case "reset-code":
      return resetCodeMail(message.data.code);
    case "already-registered":
      return alreadyRegisteredMail(appUrl);
    case "admin-invite":
      return adminInviteMail(message.data.code, appUrl);
    case "recordings-broken":
      return recordingsBrokenMail(message.data.tests, appUrl);
    case "marking-ready":
      return markingReadyMail(message.data.attemptId, appUrl);
    default:
      return premiumMailContent(message, appUrl);
  }
}
