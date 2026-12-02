import type { z } from "zod";

import type { Parsed } from "./errors";
import { entriesToObject, parseStrict, type EntrySchema } from "./parse";

/**
 * One Zod schema for a form, used on both sides (ADR 0010): the page checks the values before
 * sending to show field errors at once, and the server action made with `defineFormAction`
 * checks them again, because the server never trusts the browser.
 */
export type Form<S extends EntrySchema> = {
  readonly schema: S;
  readonly check: (values: unknown) => Parsed<z.output<S>>;
  readonly checkFormData: (data: FormData) => Parsed<z.output<S>>;
};

export function defineForm<S extends EntrySchema>(schema: S): Form<S> {
  return {
    schema,
    check: (values) => parseStrict(schema, values),
    checkFormData: (data) => parseStrict(schema, entriesToObject(data.entries())),
  };
}
