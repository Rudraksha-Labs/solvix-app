import { desc } from "drizzle-orm";

import type { Executor } from "@/lib/db";

import { testImports } from "./tables";

/** The latest imports for the Import page (story 214). */

export type ImportRecord = {
  readonly id: string;
  readonly importedBy: string;
  readonly importedAt: Date;
  readonly sourceName: string;
  readonly accepted: number;
  readonly drafts: number;
  readonly refused: number;
};

/** The latest imports, newest first: who, when, and what was accepted or refused (story 214). */
export async function recentImports(db: Executor, limit = 10): Promise<readonly ImportRecord[]> {
  return db
    .select({
      id: testImports.id,
      importedBy: testImports.importedBy,
      importedAt: testImports.importedAt,
      sourceName: testImports.sourceName,
      accepted: testImports.accepted,
      drafts: testImports.drafts,
      refused: testImports.refused,
    })
    .from(testImports)
    .orderBy(desc(testImports.importedAt))
    .limit(limit);
}
