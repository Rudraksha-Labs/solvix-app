import { z } from "zod";

import { defineForm } from "@/lib/entry";

/**
 * The forms of signing up, confirming an email and logging in (ticket 06; stories 1, 5, 7 and
 * 9). One schema each, used by the page to show field messages at once and by the server, which
 * checks again (ADR 0010). Safe to import in the browser: nothing here touches the server.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
const NEXT_MAX_LENGTH = 512;
const PERCENT = 100;

const email = z
  .string("Type an email address, like you@example.com.")
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, "Use an email address of at most 254 characters.")
  .pipe(z.email("Type an email address, like you@example.com."));

const name = z
  .string("Type your name.")
  .trim()
  .min(1, "Type your name.")
  .max(NAME_MAX_LENGTH, "Use at most 100 characters.")
  .regex(/^[^<>\p{Cc}]*$/u, "Use letters and spaces, without < or >.");

const newPassword = z
  .string("Use at least 10 characters.")
  .min(PASSWORD_MIN_LENGTH, `Use at least ${String(PASSWORD_MIN_LENGTH)} characters.`)
  .max(PASSWORD_MAX_LENGTH, "Use at most 128 characters.");

const currentPassword = z
  .string("Type your password.")
  .min(1, "Type your password.")
  .max(PASSWORD_MAX_LENGTH, "Use at most 128 characters.");

export const signUpForm = defineForm(z.strictObject({ name, email, password: newPassword }));

export const logInForm = defineForm(
  z.strictObject({
    email,
    password: currentPassword,
    next: z.string().max(NEXT_MAX_LENGTH).optional(),
  }),
);

export const confirmForm = defineForm(
  z.strictObject({
    code: z
      .string("Type the 6 digits from the email.")
      .transform((code) => code.replace(/\s/g, ""))
      .pipe(z.string().regex(/^\d{6}$/, "Type the 6 digits from the email.")),
  }),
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

const AUTH_PAGES = ["/login", "/signup", "/confirm-email"];

/**
 * Where to go after logging in: a path on this site only, never another site (an open redirect)
 * and never back to a sign-up or log-in page.
 */
export function safeNext(next: string | undefined): string {
  if (next === undefined || !/^\/(?![/\\])[^\s\\]*$/.test(next)) return "/";
  const path = next.split("?")[0] ?? "";
  return AUTH_PAGES.includes(path) ? "/" : next;
}
