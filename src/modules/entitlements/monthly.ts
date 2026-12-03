import { and, eq, sql, sum } from "drizzle-orm";

import type { Executor } from "@/lib/db";
import { MOCK_KINDS, type MockKind } from "@/lib/forms/settings";
import { nepalMonth, nextNepalMonthStart } from "@/lib/time";

import { allowanceLine, type AllowanceLine } from "./allowance";
import { allowanceGrants, allowanceUses } from "./tables";
import { rulesAt, type RulesAt } from "./tier";

/**
 * A Student's Monthly Allowance this month (stories 34 and 52 to 57): a line for each kind of
 * mock, in the order Express, Module, Full, and the moment the count starts again (the first of
 * next month, Nepal time).
 */
export type MonthlyAllowance = {
  readonly month: string;
  readonly restartsAt: Date;
  readonly kinds: readonly AllowanceLine[];
};

type PerKind = Readonly<Record<MockKind, number>>;

function perKind(rows: readonly { kind: MockKind; count: number }[]): PerKind {
  const count = (kind: MockKind): number => rows.find((row) => row.kind === kind)?.count ?? 0;
  return { express: count("express"), module: count("module"), full: count("full") };
}

/** How many mocks of each kind were started, and how many extra were given, in a month. */
async function monthCounts(db: Executor, studentId: string, month: string) {
  const [used, extra] = await Promise.all([
    db
      .select({ kind: allowanceUses.kind, count: sql<number>`count(*)::int` })
      .from(allowanceUses)
      .where(and(eq(allowanceUses.studentId, studentId), eq(allowanceUses.month, month)))
      .groupBy(allowanceUses.kind),
    db
      .select({ kind: allowanceGrants.kind, count: sum(allowanceGrants.amount).mapWith(Number) })
      .from(allowanceGrants)
      .where(and(eq(allowanceGrants.studentId, studentId), eq(allowanceGrants.month, month)))
      .groupBy(allowanceGrants.kind),
  ]);
  return { used: perKind(used), extra: perKind(extra) };
}

/** The allowance from rules already read, so a start decides from one reading. */
export async function allowanceFrom(
  db: Executor,
  studentId: string,
  at: Date,
  rules: RulesAt,
): Promise<MonthlyAllowance> {
  const month = nepalMonth(at);
  const { used, extra } = await monthCounts(db, studentId, month);
  const kinds = MOCK_KINDS.map((kind) =>
    allowanceLine({
      ...rules,
      rank: rules.standing.rank,
      kind,
      extra: extra[kind],
      used: used[kind],
    }),
  );
  return { month, restartsAt: nextNepalMonthStart(at), kinds };
}

/** What is left this month for each kind of mock (story 34), read fresh on every call. */
export async function monthlyAllowance(
  db: Executor,
  studentId: string,
  at: Date = new Date(),
): Promise<MonthlyAllowance> {
  return allowanceFrom(db, studentId, at, await rulesAt(db, studentId, at));
}
