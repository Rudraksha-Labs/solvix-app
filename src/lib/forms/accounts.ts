import { z } from "zod";

import { defineForm } from "@/lib/entry";

/**
 * The forms of signing up, confirming an email, logging in and resetting a forgotten password
 * (tickets 06 and 07; stories 1, 5, 7, 9 and 12). One schema each, used by the page to show field messages at once and by the server, which
 * checks again (ADR 0010). Safe to import in the browser: nothing here touches the server.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
const NEXT_MAX_LENGTH = 512;
const PERCENT = 100;

/** An email address as typed: trimmed and kept in lower case. */
export const emailField = z
  .string("Type an email address, like you@example.com.")
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, "Use an email address of at most 254 characters.")
  .pipe(z.email("Type an email address, like you@example.com."));

/** A person's name as typed: trimmed, with no markup. */
export const nameField = z
  .string("Type your name.")
  .trim()
  .min(1, "Type your name.")
  .max(NAME_MAX_LENGTH, "Use at most 100 characters.")
  .regex(/^[^<>\p{Cc}]*$/u, "Use letters and spaces, without < or >.");

/** A new password (story 7): 10 to 128 characters. */
export const newPasswordField = z
  .string("Use at least 10 characters.")
  .min(PASSWORD_MIN_LENGTH, `Use at least ${String(PASSWORD_MIN_LENGTH)} characters.`)
  .max(PASSWORD_MAX_LENGTH, "Use at most 128 characters.");

const currentPassword = z
  .string("Type your password.")
  .min(1, "Type your password.")
  .max(PASSWORD_MAX_LENGTH, "Use at most 128 characters.");

const email = emailField;

/** A 6-digit code from an email, spaces allowed while typing. */
export const codeField = z
  .string("Type the 6 digits from the email.")
  .transform((typed) => typed.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Type the 6 digits from the email."));

export const signUpForm = defineForm(
  z.strictObject({ name: nameField, email, password: newPasswordField }),
);

export const logInForm = defineForm(
  z.strictObject({
    email,
    password: currentPassword,
    next: z.string().max(NEXT_MAX_LENGTH).optional(),
  }),
);

export const confirmForm = defineForm(z.strictObject({ code: codeField }));

/** Forgot password, first step (story 12): the email to send the reset code to. */
export const forgotForm = defineForm(z.strictObject({ email }));

/** Forgot password, second step (story 12): the code from the email and a new password. */
export const resetForm = defineForm(
  z.strictObject({ code: codeField, password: newPasswordField }),
);

/** A form with nothing in it: sending the code again, logging out. */
export const emptyForm = defineForm(z.strictObject({}));

/** The first message for each field that is not right, in the order of the form. */
export function fieldMessages(schema: z.ZodObject, values: unknown): Record<string, string> {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const messages = new Map<string, string>();
  result.error.issues.forEach((issue) => {
    const field = String(issue.path[0] ?? "form");
    if (!messages.has(field)) messages.set(field, issue.message);
  });
  return Object.fromEntries(messages);
}

export type PasswordRule = {
  readonly met: boolean;
  readonly text: string;
  readonly filled: number;
};

/** What the rule under a new password says for a password this long (story 7). */
export function passwordRule(length: number): PasswordRule {
  const min = PASSWORD_MIN_LENGTH;
  const filled = Math.min(PERCENT, Math.round((length / min) * PERCENT));
  if (length >= min) return { met: true, text: `${String(min)} characters or more: good`, filled };
  if (length === 0) return { met: false, text: `At least ${String(min)} characters`, filled };
  return {
    met: false,
    text: `${String(min - length)} more to reach ${String(min)} characters`,
    filled,
  };
}

const AUTH_PAGES = ["/login", "/signup", "/confirm-email", "/forgot-password", "/join-admin"];

/**
 * Where to go after logging in: a path on this site only, never another site (an open redirect)
 * and never back to a sign-up or log-in page.
 */
export function safeNext(next: string | undefined): string {
  if (next === undefined || !/^\/(?![/\\])[^\s\\]*$/.test(next)) return "/";
  const path = next.split("?")[0] ?? "";
  return AUTH_PAGES.includes(path) ? "/" : next;
}
