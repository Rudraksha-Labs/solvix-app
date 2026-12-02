import type { z } from "zod";

import { fromZodError, type Parsed } from "./errors";

/** Every entry point's schema: an object whose unknown fields are refused. */
export type EntrySchema = z.ZodObject;

/** True for a `z.strictObject`: one that refuses unknown fields. */
export function isStrict(schema: EntrySchema): boolean {
  return schema.def.catchall?._zod.def.type === "never";
}

/**
 * Parse outside input with a strict schema: unknown fields are refused, never stored (ADR 0010).
 * A schema that is not strict is a programming error and throws, so it is caught by the first test.
 */
export function parseStrict<S extends EntrySchema>(schema: S, input: unknown): Parsed<z.output<S>> {
  if (!isStrict(schema)) throw new TypeError("Entry schemas must be made with z.strictObject.");
  const result = schema.safeParse(input);
  if (!result.success) return { ok: false, error: fromZodError(result.error) };
  return { ok: true, data: result.data };
}

type RawValue = string | File;

/** React's own hidden fields in a form whose action is a server action; never the sender's. */
const REACT_ACTION_FIELD = "$ACTION_";
type FieldValue = RawValue | RawValue[];

/**
 * Form data or search parameters as a plain object: a name sent once is a value, a name sent
 * more than once a list. React's own hidden fields are left out. The schema then decides what is
 * allowed.
 */
export function entriesToObject(entries: Iterable<[string, RawValue]>): Record<string, FieldValue> {
  const values = new Map<string, FieldValue>();
  for (const [name, value] of entries) {
    if (name.startsWith(REACT_ACTION_FIELD)) continue;
    const earlier = values.get(name);
    if (earlier === undefined) values.set(name, value);
    else values.set(name, Array.isArray(earlier) ? [...earlier, value] : [earlier, value]);
  }
  return Object.fromEntries(values);
}
