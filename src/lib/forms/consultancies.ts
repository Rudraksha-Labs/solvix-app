import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { EMAIL_MAX_LENGTH } from "./accounts";

/**
 * The forms of Consultancies and Partner Codes (ticket 13; stories 4 and 193 to 198): an Admin
 * adding and editing a Consultancy, switching its code off and on, and a Student entering a
 * code. One schema each, used by the page to mark a field at once and by the server, which
 * checks again (ADR 0010). Safe to import in the browser.
 */

export const CODE_MIN_LENGTH = 6;
export const CODE_MAX_LENGTH = 12;
const CONSULTANCY_NAME_MAX = 120;
const CONTACT_MAX = 100;
const PHONE_MAX = 30;
export const NOTE_MAX = 1000;
/** Longer than any code: what a Student types is answered "not known", not refused by a rule. */
const ENTRY_MAX = 40;

const CODE_RULE = `A Partner Code is ${String(CODE_MIN_LENGTH)} to ${String(CODE_MAX_LENGTH)} letters and digits, with no spaces.`;
/** 6 to 12 capital letters and digits (CODE_MIN_LENGTH to CODE_MAX_LENGTH). */
const CODE_SHAPE = /^[A-Z0-9]{6,12}$/;

/** True when this is how a Partner Code looks (already in capitals). */
export function isPartnerCodeShape(code: string): boolean {
  return CODE_SHAPE.test(code);
}

/** A Partner Code (story 194): 6 to 12 letters and digits, kept in capitals, matched so. */
export const partnerCodeField = z
  .string(CODE_RULE)
  .trim()
  .toUpperCase()
  .regex(CODE_SHAPE, CODE_RULE);

/** One line of plain words, with no markup or control characters. */
function lineField(missing: string, max: number): z.ZodType<string, string> {
  return z
    .string(missing)
    .trim()
    .min(1, missing)
    .max(max, `Use at most ${String(max)} characters.`)
    .regex(/^[^<>\p{Cc}]*$/u, "Use words without < or >.");
}

const phoneField = z
  .string("Give a phone number, or leave it empty.")
  .trim()
  .max(PHONE_MAX, `Use at most ${String(PHONE_MAX)} characters.`)
  .regex(/^$|^\+?[0-9][0-9 ()-]*$/, "Use digits, spaces, + ( ) and -.");

const optionalEmail = z
  .string("Give an email address, or leave it empty.")
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, "Use an email address of at most 254 characters.")
  .refine(
    (typed) => typed === "" || z.email().safeParse(typed).success,
    "Type an email address, like name@example.com, or leave it empty.",
  );

const noteField = z
  .string("Write a note, or leave it empty.")
  .trim()
  .max(NOTE_MAX, `Use at most ${String(NOTE_MAX)} characters.`);

const details = {
  name: lineField("Give the Consultancy's name.", CONSULTANCY_NAME_MAX),
  contactPerson: lineField("Give a contact person.", CONTACT_MAX),
  phone: phoneField,
  email: optionalEmail,
  note: noteField,
};

/** Add a Consultancy with its one Partner Code (stories 193 and 194). */
export const addConsultancyForm = defineForm(
  z.strictObject({ ...details, partnerCode: partnerCodeField }),
);

/** Edit a Consultancy's details; its code only while no Student has used it (story 198). */
export const editConsultancyForm = defineForm(
  z.strictObject({
    consultancyId: z.uuid(),
    ...details,
    partnerCode: partnerCodeField.optional(),
  }),
);

export type ConsultancyDetails = z.output<typeof addConsultancyForm.schema>;
export type ConsultancyEdit = z.output<typeof editConsultancyForm.schema>;

/** Switch a Consultancy's Partner Code off or on (story 195). */
export const codeSwitchForm = defineForm(
  z.strictObject({
    consultancyId: z.uuid(),
    /** Kept as the words sent, so the module checks the same shape again. */
    active: z.enum(["on", "off"]),
  }),
);

/** Name one Consultancy: its Students' CSV. */
export const consultancyIdForm = defineForm(z.strictObject({ consultancyId: z.uuid() }));

/** A Student's Partner Code, in the pop-up or in Settings (story 4). */
export const partnerCodeEntry = defineForm(
  z.strictObject({
    code: z
      .string("Type the code, or skip for now.")
      .trim()
      .toUpperCase()
      .min(1, "Type the code, or skip for now.")
      .max(ENTRY_MAX, "We do not know that code. Check it, or skip for now."),
  }),
);

export const REASON_MIN = 5;
export const REASON_MAX = 500;
const REASON_MISSING = "Write a reason. The Student reads it.";

/** Approve a waiting Consultancy Link (story 200). */
export const approveLinkForm = defineForm(z.strictObject({ linkId: z.uuid() }));

/**
 * Reject a waiting Consultancy Link with a reason the Student reads in Settings (story 201):
 * plain words, without markup or control characters other than new lines.
 */
export const rejectLinkForm = defineForm(
  z.strictObject({
    linkId: z.uuid(),
    reason: z
      .string(REASON_MISSING)
      .trim()
      .min(REASON_MIN, REASON_MISSING)
      .max(REASON_MAX, `Use at most ${String(REASON_MAX)} characters.`)
      .regex(/^[^<>]*$/, "Use words without < or >.")
      .regex(/^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/, "Use plain text."),
  }),
);

const SUGGEST_MIN = 4;
const SUGGEST_FIRST_WORD = 8;
const SUGGEST_JOINED = 6;
const YEAR_DIGITS = 100;

/**
 * A Partner Code suggested from the name (story 194): the first word's letters (or the first few
 * words' when it is short) and the year's last two digits; empty when the name has no letters.
 */
export function suggestPartnerCode(name: string, year: number): string {
  const words = name
    .toUpperCase()
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Z0-9]/g, ""))
    .filter((word) => word !== "");
  const first = words[0];
  if (first === undefined) return "";
  const base =
    first.length >= SUGGEST_MIN
      ? first.slice(0, SUGGEST_FIRST_WORD)
      : words.join("").slice(0, SUGGEST_JOINED);
  return base.padEnd(SUGGEST_MIN, "X") + String(year % YEAR_DIGITS).padStart(2, "0");
}
