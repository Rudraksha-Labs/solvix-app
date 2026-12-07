import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { EXTRA_MOCKS_MAX, extraMocksInput } from "./allowance";
import { DECISION_REASON_MAX, DECISION_REASON_MIN } from "./premium";

/**
 * The Admin's Students pages (ticket 40; stories 182 to 192): the list's address (search, the
 * Tier and Consultancy filters, the page), the CSV download, and the changes to one Student, each
 * with a reason. One schema each, used by the page and checked again by the server (ADR 0010).
 * Safe to import in the browser.
 */

export const STUDENTS_PATH = "/admin/students";
export const STUDENTS_PER_PAGE = 25;
export const SEARCH_MAX = 100;

/** The Tier filter: every Tier, one Tier by rank (DS-9: never its name), or on a Trial. */
export const TIER_FILTERS = ["all", "0", "1", "2", "premium", "trial"] as const;
export type TierFilter = (typeof TIER_FILTERS)[number];

/** The Consultancy filter: "all", "none", or one Consultancy by id. */
export type ConsultancyFilter = string;

/** Plain words on one line: no markup and no control characters. */
const ONE_LINE = /^[^<>\p{Cc}]*$/u;
/** Plain text on one or more lines, with no control characters but new lines and tabs. */
const PLAIN_LINES = /^(?:[^\p{Cc}]|[\n\r\t])*$/u;

const searchField = z
  .string()
  .trim()
  .max(SEARCH_MAX, `Search with at most ${String(SEARCH_MAX)} characters.`)
  .regex(ONE_LINE, "Search with plain words.");

const tierField = z.enum(TIER_FILTERS);
const consultancyField = z.union([z.literal("all"), z.literal("none"), z.uuid()]);

/** The filters, as the list's address and the CSV download send them. */
const filterShape = {
  q: searchField.optional(),
  tier: tierField.optional(),
  consultancy: consultancyField.optional(),
};

/** The Students list's address: `?q=sita&tier=trial&consultancy=<id>&page=2`. */
export const studentsQuery = z.strictObject({
  ...filterShape,
  page: z.coerce.number().int().min(1).max(100_000).optional(),
});

export type StudentsQuery = {
  readonly q: string;
  readonly tier: TierFilter;
  readonly consultancy: ConsultancyFilter;
  readonly page: number;
};

/** The address's values with their defaults. */
export function queryOf(parsed: z.output<typeof studentsQuery>): StudentsQuery {
  return {
    q: parsed.q ?? "",
    tier: parsed.tier ?? "all",
    consultancy: parsed.consultancy ?? "all",
    page: parsed.page ?? 1,
  };
}

/** The list's address for these values; defaults are left out. */
export function studentsHref(query: Partial<StudentsQuery>): string {
  const params = new URLSearchParams();
  if (query.q !== undefined && query.q !== "") params.set("q", query.q);
  if (query.tier !== undefined && query.tier !== "all") params.set("tier", query.tier);
  if (query.consultancy !== undefined && query.consultancy !== "all")
    params.set("consultancy", query.consultancy);
  if (query.page !== undefined && query.page > 1) params.set("page", String(query.page));
  const text = params.toString();
  return text === "" ? STUDENTS_PATH : `${STUDENTS_PATH}?${text}`;
}

/** Download the list as CSV, with the filters shown (story 192). */
export const studentsCsvForm = defineForm(z.strictObject(filterShape));

export const REASON_MISSING = "Write a reason first.";

/** A reason kept in the history of actions: plain words, 5 to 500 characters. */
const reasonField = z
  .string(REASON_MISSING)
  .trim()
  .min(DECISION_REASON_MIN, REASON_MISSING)
  .max(DECISION_REASON_MAX, `Use at most ${String(DECISION_REASON_MAX)} characters.`)
  .regex(/^[^<>]*$/, "Use words without < or >.")
  .regex(PLAIN_LINES, "Use plain text.");

const studentId = z.uuid();

/** Deactivate a Student's account, with a reason (story 189). */
export const deactivateStudentForm = defineForm(z.strictObject({ studentId, reason: reasonField }));

/** Reactivate it: nothing is taken away, so no reason is asked. */
export const reactivateStudentForm = defineForm(z.strictObject({ studentId }));

/** End a running Trial today, with a reason (story 187). */
export const endTrialForm = defineForm(z.strictObject({ studentId, reason: reasonField }));

/** Start a Trial by hand for a linked Basic Student who never had one, with a reason (story 187). */
export const startTrialForm = defineForm(z.strictObject({ studentId, reason: reasonField }));

/** "How many" as the number field sends it: a whole number written in digits. */
const amountField = z
  .string("Give a whole number of mocks.")
  .trim()
  .regex(/^\d{1,3}$/, "Give a whole number of mocks.")
  .transform(Number)
  .pipe(extraMocksInput.shape.amount);

/** Give extra mocks for this month, with a reason (story 188); Entitlements checks it again. */
export const extraMocksForm = defineForm(
  z.strictObject({
    studentId,
    kind: extraMocksInput.shape.kind,
    amount: amountField,
    reason: extraMocksInput.shape.reason,
  }),
);

export { EXTRA_MOCKS_MAX };
