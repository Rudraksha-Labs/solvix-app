import { z } from "zod";

import { TEST_KINDS, type TestKind } from "@/lib/test-format";

/**
 * The "Show all" pop-up's place in the page's address (decision 186): which Module and Test Kind
 * it shows (`show=reading-express`), the search (`q`) and the page (`page`). Read on the server
 * and never trusted: anything else shows no pop-up, a search keeps at most 100 characters and a
 * page that is not a positive whole number is the first. Shared by the Tests and Results pages.
 */

export const QUERY_MAX = 100;
const PAGE_MAX = 10_000;

export type ShowAll<M extends string> = {
  readonly module: M;
  readonly kind: TestKind;
  readonly query: string;
  readonly page: number;
};

export type RawShowAll = {
  readonly show?: unknown;
  readonly q?: unknown;
  readonly page?: unknown;
};

const queryOf = (value: unknown): string =>
  typeof value === "string" ? value.trim().slice(0, QUERY_MAX) : "";

function pageNumber(value: unknown): number {
  const parsed = z.coerce.number().int().min(1).max(PAGE_MAX).safeParse(value);
  return typeof value === "string" && parsed.success ? parsed.data : 1;
}

/** The pop-up the address asks for, or null. */
export function showAllOf<M extends string>(
  modules: readonly M[],
  raw: RawShowAll,
): ShowAll<M> | null {
  if (typeof raw.show !== "string") return null;
  const [name, kindName, ...rest] = raw.show.split("-");
  const found = modules.find((item) => item === name);
  const kind = TEST_KINDS.find((item) => item === kindName);
  if (found === undefined || kind === undefined || rest.length > 0) return null;
  return { module: found, kind, query: queryOf(raw.q), page: pageNumber(raw.page) };
}

/** The address of the pop-up for one Module and Test Kind, from the page's own address. */
export function showAllHref(
  base: string,
  show: { readonly module: string; readonly kind: TestKind },
  change: { readonly query?: string; readonly page?: number } = {},
): string {
  const [path = base, search = ""] = base.split("?");
  const params = new URLSearchParams(search);
  params.set("show", `${show.module}-${show.kind}`);
  if (change.query !== undefined && change.query !== "") params.set("q", change.query);
  if (change.page !== undefined && change.page > 1) params.set("page", String(change.page));
  return `${path}?${params.toString()}`;
}

const folded = (text: string): string => text.toLocaleLowerCase().replace(/\s+/g, " ").trim();

/** A title matches a search when it contains it, in any case and spacing; text only. */
export function matchesQuery(title: string, query: string): boolean {
  return folded(title).includes(folded(query));
}

export type Page<T> = {
  readonly items: readonly T[];
  readonly page: number;
  readonly pages: number;
  readonly total: number;
};

/** One page of a list; a page past the end is the last. */
export function pageOf<T>(items: readonly T[], page: number, size: number): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const shown = Math.min(Math.max(1, page), pages);
  const from = (shown - 1) * size;
  return { items: items.slice(from, from + size), page: shown, pages, total: items.length };
}
