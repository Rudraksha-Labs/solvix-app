import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Executor, Transaction } from "@/lib/db";
import {
  addConsultancyForm,
  codeSwitchForm,
  editConsultancyForm,
  type ConsultancyDetails,
} from "@/lib/forms/consultancies";

import { codeUsed } from "./reads";
import { consultancies } from "./tables";
import { isUniqueViolation } from "./unique";

/**
 * Consultancies and their one Partner Code, as an Admin manages them (stories 193 to 198). Every
 * change is checked again here with the page's own schema and written with its line in the Admin
 * action record, in one transaction. A code a Student has used is never changed (story 198).
 */

type Refused<R extends string> = { readonly ok: false; readonly reason: R };

export type AddConsultancyResult =
  | {
      readonly ok: true;
      readonly consultancy: {
        readonly id: string;
        readonly name: string;
        readonly partnerCode: string;
      };
    }
  | Refused<"invalid" | "code-taken">;

export type EditConsultancyResult =
  | { readonly ok: true; readonly name: string }
  | Refused<"invalid" | "not-found" | "code-taken" | "code-used">;

export type SwitchCodeResult =
  | { readonly ok: true; readonly active: boolean; readonly partnerCode: string }
  | Refused<"invalid" | "not-found">;

const INVALID = { ok: false, reason: "invalid" } as const;
const NOT_FOUND = { ok: false, reason: "not-found" } as const;
const CODE_TAKEN = { ok: false, reason: "code-taken" } as const;
/** The links that count as joined: waiting or approved, never a rejected one. */

const idSchema = z.uuid();

function record(tx: Transaction, adminId: string, consultancyId: string, what: string) {
  return recordAdminAction(tx, {
    adminId,
    subject: "consultancy",
    subjectId: consultancyId,
    what,
    at: new Date(),
  });
}

/** True when another Consultancy has this code (codes are kept in capitals). */
async function codeTaken(db: Executor, code: string, except?: string): Promise<boolean> {
  const same = eq(consultancies.partnerCode, code);
  const where = except === undefined ? same : and(same, ne(consultancies.id, except));
  const [row] = await db.select({ id: consultancies.id }).from(consultancies).where(where);
  return row !== undefined;
}

/** Run a write; a code taken by a request that crossed this one is answered "code-taken". */
async function unlessCodeTaken<R>(write: () => Promise<R>): Promise<R | typeof CODE_TAKEN> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) return CODE_TAKEN;
    throw error;
  }
}

function insertConsultancy(db: Executor, adminId: string, input: ConsultancyDetails) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(consultancies)
      .values(input)
      .returning({ id: consultancies.id, name: consultancies.name });
    const id = row?.id ?? "";
    await record(tx, adminId, id, `added the Consultancy with code ${input.partnerCode}`);
    return {
      ok: true,
      consultancy: { id, name: row?.name ?? input.name, partnerCode: input.partnerCode },
    } as const;
  });
}

/** Add a Consultancy with its one Partner Code, switched on (stories 193 and 194). */
export async function addConsultancy(
  db: Executor,
  adminId: string,
  input: unknown,
): Promise<AddConsultancyResult> {
  const checked = addConsultancyForm.check(input);
  if (!checked.ok || !idSchema.safeParse(adminId).success) return INVALID;
  if (await codeTaken(db, checked.data.partnerCode)) return CODE_TAKEN;
  return unlessCodeTaken(() => insertConsultancy(db, adminId, checked.data));
}

type ConsultancyRow = typeof consultancies.$inferSelect;

async function lockedConsultancy(tx: Transaction, id: string): Promise<ConsultancyRow | null> {
  const [row] = await tx.select().from(consultancies).where(eq(consultancies.id, id)).for("update");
  return row ?? null;
}

/** Whether the code may become `wanted`: unchanged, or unused and free. */
async function codeChange(
  tx: Transaction,
  row: ConsultancyRow,
  wanted: string | undefined,
): Promise<"same" | "change" | "code-used" | "code-taken"> {
  if (wanted === undefined || wanted === row.partnerCode) return "same";
  if (await codeUsed(tx, row.id)) return "code-used";
  return (await codeTaken(tx, wanted, row.id)) ? "code-taken" : "change";
}

function edit(db: Executor, adminId: string, input: z.output<typeof editConsultancyForm.schema>) {
  const { consultancyId, partnerCode, ...fields } = input;
  return db.transaction(async (tx): Promise<EditConsultancyResult> => {
    const row = await lockedConsultancy(tx, consultancyId);
    if (row === null) return NOT_FOUND;
    const change = await codeChange(tx, row, partnerCode);
    if (change === "code-used" || change === "code-taken") return { ok: false, reason: change };
    const code = change === "change" && partnerCode !== undefined ? partnerCode : row.partnerCode;
    await tx
      .update(consultancies)
      .set({ ...fields, partnerCode: code, updatedAt: new Date() })
      .where(eq(consultancies.id, row.id));
    await record(tx, adminId, row.id, "changed the Consultancy's details");
    if (code !== row.partnerCode)
      await record(
        tx,
        adminId,
        row.id,
        `changed the Partner Code from ${row.partnerCode} to ${code}`,
      );
    return { ok: true, name: fields.name };
  });
}

/** Edit a Consultancy's details, and its code only while no Student has used it (story 198). */
export async function editConsultancy(
  db: Executor,
  adminId: string,
  input: unknown,
): Promise<EditConsultancyResult> {
  const checked = editConsultancyForm.check(input);
  if (!checked.ok || !idSchema.safeParse(adminId).success) return INVALID;
  return unlessCodeTaken(() => edit(db, adminId, checked.data));
}

/** Switch a Partner Code off or on (story 195); Students already linked stay linked. */
export async function switchPartnerCode(
  db: Executor,
  adminId: string,
  input: unknown,
): Promise<SwitchCodeResult> {
  const checked = codeSwitchForm.check(input);
  if (!checked.ok || !idSchema.safeParse(adminId).success) return INVALID;
  const { consultancyId } = checked.data;
  const active = checked.data.active === "on";
  return db.transaction(async (tx): Promise<SwitchCodeResult> => {
    const row = await lockedConsultancy(tx, consultancyId);
    if (row === null) return NOT_FOUND;
    if (row.codeActive !== active) {
      await tx
        .update(consultancies)
        .set({ codeActive: active, updatedAt: new Date() })
        .where(eq(consultancies.id, row.id));
      const word = active ? "on" : "off";
      await record(tx, adminId, row.id, `switched the Partner Code ${row.partnerCode} ${word}`);
    }
    return { ok: true, active, partnerCode: row.partnerCode };
  });
}
