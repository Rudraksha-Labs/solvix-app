import { z } from "zod";

/**
 * The small building blocks of the format's schema, each with the checker's own words
 * (`docs/solvix-test-format/check.py`), so an Admin reads the same reason from the import as
 * from the checker.
 */

/** The longest text a field may hold unless it says otherwise (as the checker). */
export const LONGEST_TEXT = 20_000;

/** A field of text: present, not blank, at most `max` characters; kept exactly as typed. */
export function text(key: string, max = LONGEST_TEXT): z.ZodString {
  return z
    .string({
      error: (issue) =>
        issue.input === undefined || issue.input === null
          ? `"${key}" is missing or empty`
          : `"${key}" must be text in quotes`,
    })
    .refine((value) => value.trim() !== "", `"${key}" is missing or empty`)
    .refine((value) => value.length <= max, `"${key}" is longer than ${String(max)} characters`);
}

/** A field of text that may be left empty when it is written (the checker's `required=False`). */
export function blankableText(key: string, max = LONGEST_TEXT): z.ZodString {
  return z
    .string({ error: `"${key}" must be text in quotes` })
    .refine((value) => value.length <= max, `"${key}" is longer than ${String(max)} characters`);
}

/** A whole number from `min` to `max`, refused with `message` otherwise. */
export function whole(min: number, max: number, message: string): z.ZodNumber {
  return z.number({ error: message }).int(message).min(min, message).max(max, message);
}

/** One of a few fixed values, refused with `message` otherwise. */
export function oneOf<const T extends readonly [z.core.util.Literal, ...z.core.util.Literal[]]>(
  values: T,
  message: string,
): z.ZodLiteral<T[number]> {
  return z.literal(values, { error: message });
}

/** A list with at least `min` items, refused with `message` when it is not one or is shorter. */
export function list<T extends z.ZodType>(item: T, min: number, message: string): z.ZodArray<T> {
  return z.array(item, { error: message }).min(min, message);
}

const NOT_AN_OBJECT = "must be an object written in { }";

type Shape = Readonly<Record<string, z.ZodType>>;

/**
 * Words for fields that are known to the format but do not belong in this place; a function is
 * given the object, for words that name its question.
 */
export type Misplaced = Readonly<Record<string, string | ((input: unknown) => string)>>;

/** What a strict object says about fields it does not describe. */
export type StrictWords = {
  readonly misplaced?: Misplaced;
  /** What to say when the object is missing altogether. */
  readonly missing?: string;
  /** The fields to name as allowed, when more are allowed here than this shape holds. */
  readonly allowed?: readonly string[];
};

/** One line for each field not described (the problems split them, ticket 17). */
function unknownWords(
  keys: readonly string[],
  input: unknown,
  words: Required<StrictWords>,
): string {
  const allowed = words.allowed.join(", ");
  return keys
    .map((key) => {
      const found = words.misplaced[key];
      if (found === undefined) return `unknown field "${key}" (allowed: ${allowed})`;
      return typeof found === "string" ? found : found(input);
    })
    .join("\n");
}

/**
 * An object that refuses any field it does not describe (README section 4: "Any field not
 * described on this page is refused"), saying which, and what is allowed there.
 */
export function strict<S extends Shape>(
  shape: S,
  words: StrictWords = {},
): z.ZodObject<S, z.core.$strict> {
  const all = {
    misplaced: words.misplaced ?? {},
    missing: words.missing ?? NOT_AN_OBJECT,
    allowed: words.allowed ?? Object.keys(shape),
  };
  return z.strictObject(shape, {
    error: (issue) => {
      if (issue.code === "unrecognized_keys") return unknownWords(issue.keys, issue.input, all);
      return issue.input === undefined ? all.missing : NOT_AN_OBJECT;
    },
  });
}

/** Adds one problem at a place inside the value being refined. */
export function problem(
  context: z.RefinementCtx,
  path: readonly PropertyKey[],
  message: string,
): void {
  context.addIssue({ code: "custom", path: [...path], message });
}

/** The ids that appear more than once. */
export function repeated(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}

/** Whether a value is not an object written in { } (a list, text, a number or nothing). */
export function isNotObject(value: unknown): boolean {
  return typeof value !== "object" || value === null || Array.isArray(value);
}
