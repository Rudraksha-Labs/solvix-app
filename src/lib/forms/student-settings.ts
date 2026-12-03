import { z } from "zod";

import { defineForm } from "@/lib/entry";
import { nepalDate } from "@/lib/time";

import { nameField, newPasswordField, PASSWORD_MAX_LENGTH } from "./accounts";

/**
 * The Student's Settings page (ticket 12; stories 15 to 18, 21 to 24 and 277): its sections and
 * the forms of each. One schema per form, used by the page to mark a field at once and by the
 * server, which checks again (ADR 0010). Safe to import in the browser.
 */

export const SETTINGS_SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "password", label: "Password" },
  { id: "goal", label: "Goal" },
  { id: "consultancy", label: "Consultancy" },
  { id: "tier", label: "Tier" },
  { id: "appearance", label: "Appearance" },
  { id: "emails", label: "Emails" },
  { id: "account", label: "Account" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export const SETTINGS_PATH = "/settings";

export function sectionPath(id: SettingsSectionId): string {
  return `${SETTINGS_PATH}/${id}`;
}

/**
 * The section an address names (`/settings/goal`), or Profile for `/settings` itself (decision
 * 139: Profile first), with whether the address named it; null for anything else.
 */
export function sectionOf(
  segments: readonly string[] | undefined,
): { readonly id: SettingsSectionId; readonly named: boolean } | null {
  if (segments === undefined || segments.length === 0) return { id: "profile", named: false };
  if (segments.length !== 1) return null;
  const found = SETTINGS_SECTIONS.find((section) => section.id === segments[0]);
  return found === undefined ? null : { id: found.id, named: true };
}

/** Profile (story 16): only the name changes here. */
export const nameForm = defineForm(z.strictObject({ name: nameField }));

/** Password (story 17): the current password, then a new one. */
export const passwordForm = defineForm(
  z.strictObject({
    currentPassword: z
      .string("Type your current password.")
      .min(1, "Type your current password.")
      .max(PASSWORD_MAX_LENGTH, "Use at most 128 characters."),
    newPassword: newPasswordField,
  }),
);

/** The target Band Scores offered, in half bands (story 18; the prototype's list). */
export const GOAL_BANDS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_LENGTH = 10;
const YEARS_AHEAD = 3;

/** A real calendar day written as "2027-01-24". */
function isRealDay(iso: string): boolean {
  const day = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, ISO_DATE_LENGTH) === iso;
}

/** The last exam date accepted: three years from today, in Nepal time. */
function latestExamDate(today: string): string {
  return `${String(Number(today.slice(0, 4)) + YEARS_AHEAD)}${today.slice(4)}`;
}

const examDateField = z
  .string("Choose your exam date.")
  .max(ISO_DATE_LENGTH, "Choose a date from the calendar.")
  .refine((typed) => typed === "" || (ISO_DATE.test(typed) && isRealDay(typed)), {
    error: "Choose a date from the calendar.",
    abort: true,
  })
  .refine((typed) => typed === "" || typed > nepalDate(new Date()), {
    error: "Choose a date after today.",
    abort: true,
  })
  .refine((typed) => typed === "" || typed <= latestExamDate(nepalDate(new Date())), {
    error: "Choose a date within the next three years.",
  })
  .transform((typed) => (typed === "" ? null : typed));

const targetBandField = z
  .union([z.literal(""), z.enum(GOAL_BANDS)], "Choose a band from the list.")
  .transform((chosen) => (chosen === "" ? null : Number(chosen)));

const DAY_MS = 24 * 60 * 60 * 1000;

/** The first exam date allowed: tomorrow, in Nepal time (for the date picker's lower end). */
export function firstExamDate(): string {
  return nepalDate(new Date(Date.now() + DAY_MS));
}

/** Goal (story 18): a target band and an exam date in the future; either may be left empty. */
export const goalForm = defineForm(
  z.strictObject({ targetBand: targetBandField, examDate: examDateField }),
);

/** The Student's Goal as kept: both parts optional (spec, Data). */
export type Goal = { readonly targetBand: number | null; readonly examDate: string | null };

/** A kept Goal as the form's values. */
export function goalShown(goal: Goal): { readonly targetBand: string; readonly examDate: string } {
  return {
    targetBand: goal.targetBand === null ? "" : goal.targetBand.toFixed(1),
    examDate: goal.examDate ?? "",
  };
}

/** Appearance (story 22): the Animations switch. The theme has its own switch and action. */
export const appearanceInput = z.strictObject({ animations: z.boolean() });

/** Emails (story 23, decision 112): the one email a Student may turn off, new Tests. */
export const emailsInput = z.strictObject({ newTests: z.boolean() });

/** The emails always sent, each with why it cannot be turned off (story 23). */
export const ALWAYS_SENT_EMAILS = [
  { label: "Confirming your email address", reason: "You need it to start your first test." },
  { label: "Resetting your password", reason: "You asked for it, to get back into your account." },
  { label: "A Premium Request decided", reason: "You need to know what happened to your payment." },
  { label: "A Marking ready", reason: "Your Writing Result is waiting for you." },
  {
    label: "Your Premium Period ending and ended",
    reason: "So that what you paid for never stops without warning.",
  },
] as const;
