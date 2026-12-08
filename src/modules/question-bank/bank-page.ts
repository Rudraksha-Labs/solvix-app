import { count, desc } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { rowsOf, whereOf, type BankFilter, type BankRow } from "./reads";
import { tests } from "./tables";

/** How many Tests match the filters. */
async function totalOf(db: Executor, filter: BankFilter): Promise<number> {
  const [found] = await db.select({ total: count() }).from(tests).where(whereOf(filter));
  return found?.total ?? 0;
}

/** How many Tests the list shows a page (owner, 8 December 2026). */
export const BANK_PAGE_SIZE = 25;

export type BankPage = {
  readonly rows: readonly BankRow[];
  readonly page: number;
  readonly pages: number;
  readonly total: number;
};

/**
 * One page of the Question Bank, newest first, filtered (owner, 8 December 2026): only this
 * page's Tests are read and checked, so the list stays quick however many Tests there are. A
 * page past the end is the last.
 */
export async function bankPage(
  db: Executor,
  filter: BankFilter,
  size: number = BANK_PAGE_SIZE,
): Promise<BankPage> {
  const total = await totalOf(db, filter);
  const at = { pages: Math.max(1, Math.ceil(total / size)), page: 1 };
  at.page = Math.min(filter.page ?? 1, at.pages);
  const selected = await db
    .select()
    .from(tests)
    .where(whereOf(filter))
    .orderBy(desc(tests.createdAt), tests.id)
    .limit(size)
    .offset((at.page - 1) * size);
  return { rows: await rowsOf(db, selected), ...at, total };
}
