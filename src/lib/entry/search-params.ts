import type { z } from "zod";

import type { Parsed } from "./errors";
import { entriesToObject, parseStrict, type EntrySchema } from "./parse";

/** Search or address parameters as a page receives them, or as a URL holds them. */
export type RawParams = Readonly<Record<string, string | string[] | undefined>> | URLSearchParams;

function toObject(raw: RawParams): Record<string, unknown> {
  if (raw instanceof URLSearchParams) return entriesToObject(raw.entries());
  return Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined));
}

/**
 * A page's search parameters checked with a strict schema (ADR 0010). Values arrive as text, so
 * a number is read with `z.coerce.number()`. On a refusal a page shows "not found".
 */
export function parseSearchParams<S extends EntrySchema>(
  schema: S,
  raw: RawParams,
): Parsed<z.output<S>> {
  return parseStrict(schema, toObject(raw));
}

/** A dynamic route's address parameters (`[id]`), checked the same way. */
export function parseParams<S extends EntrySchema>(schema: S, raw: RawParams): Parsed<z.output<S>> {
  return parseStrict(schema, toObject(raw));
}
