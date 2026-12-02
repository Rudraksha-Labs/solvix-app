import { and, eq, sql } from "drizzle-orm";

import type { Database } from "@/lib/db";

import { mailRecords } from "./tables";
import type { TemplateName } from "./templates";

export type MailState = "waiting" | "sent" | "failed";

export type MailRecord = {
  readonly id: string;
  readonly template: string;
  readonly to: string;
  readonly state: MailState;
  readonly tries: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

export async function createRecord(
  db: Database,
  mail: { readonly template: TemplateName; readonly to: string },
  now: Date,
): Promise<string> {
  const [row] = await db
    .insert(mailRecords)
    .values({ template: mail.template, to: mail.to, createdAt: now, updatedAt: now })
    .returning({ id: mailRecords.id });
  if (row === undefined) throw new Error("The mail record was not stored.");
  return row.id;
}

/** The record of one mail, or null when there is none. */
export async function mailRecord(db: Database, id: string): Promise<MailRecord | null> {
  const rows = await db.select().from(mailRecords).where(eq(mailRecords.id, id));
  return rows[0] ?? null;
}

/**
 * Counts one more try of a mail still waiting and gives its address; null when it was already
 * sent or recorded as failed, or never existed, so a job run twice sends nothing twice.
 */
export async function startTry(
  db: Database,
  id: string,
  now: Date,
): Promise<{ readonly to: string; readonly tries: number } | null> {
  const rows = await db
    .update(mailRecords)
    .set({ tries: sql`${mailRecords.tries} + 1`, updatedAt: now })
    .where(and(eq(mailRecords.id, id), eq(mailRecords.state, "waiting")))
    .returning({ to: mailRecords.to, tries: mailRecords.tries });
  return rows[0] ?? null;
}

export async function finish(
  db: Database,
  id: string,
  outcome: { readonly state: "sent" | "failed"; readonly now: Date },
): Promise<void> {
  await db
    .update(mailRecords)
    .set({ state: outcome.state, updatedAt: outcome.now })
    .where(eq(mailRecords.id, id));
}
