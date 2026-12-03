import { recordAdminAction } from "@/lib/admin-actions";
import type { Database } from "@/lib/db";
import { extraMocksInput, type ExtraMocksInput } from "@/lib/forms/allowance";
import { MOCK_KIND_WORDS, problemsOf } from "@/lib/forms/settings";
import { nepalMonth } from "@/lib/time";

import { allowanceGrants } from "./tables";

export type ExtraMocksGrant = {
  readonly studentId: string;
  readonly admin: { readonly id: string };
  /** As sent; checked here before anything is stored. */
  readonly input: unknown;
  readonly at?: Date;
};

export type ExtraMocksResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly problems: Readonly<Record<string, string>> };

/** "2 extra Module Mocks", "1 extra Express Mock". */
function mocksWords(amount: number, kind: keyof typeof MOCK_KIND_WORDS): string {
  const words = MOCK_KIND_WORDS[kind];
  return `${String(amount)} extra ${amount === 1 ? words.slice(0, -1) : words}`;
}

/**
 * Give a Student extra mocks for the current month (spec, Data: Allowance grant; ticket 40 adds
 * the Admin's screen): refused with a reason for each wrong value, otherwise stored with the
 * Admin's action line in one transaction, and added to this month's allowance at once.
 */
export async function grantExtraMocks(
  db: Database,
  grant: ExtraMocksGrant,
): Promise<ExtraMocksResult> {
  const parsed = extraMocksInput.safeParse(grant.input);
  if (!parsed.success) return { ok: false, problems: problemsOf(parsed.error) };
  await storeGrant(db, grant, parsed.data, grant.at ?? new Date());
  return { ok: true };
}

/** The grant and its Admin action line, in one transaction. */
async function storeGrant(
  db: Database,
  grant: ExtraMocksGrant,
  { kind, amount, reason }: ExtraMocksInput,
  at: Date,
): Promise<void> {
  const { studentId, admin } = grant;
  const month = nepalMonth(at);
  await db.transaction(async (tx) => {
    await tx
      .insert(allowanceGrants)
      .values({ studentId, month, kind, amount, reason, at, adminId: admin.id });
    const what = `gave ${mocksWords(amount, kind)} for ${month}`;
    const entry = {
      adminId: admin.id,
      subject: "student",
      subjectId: studentId,
      what,
      reason,
      at,
    } as const;
    await recordAdminAction(tx, entry);
  });
}
