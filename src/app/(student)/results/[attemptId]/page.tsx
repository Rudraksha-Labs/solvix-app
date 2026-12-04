import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { studentGoal } from "@/modules/accounts";
import { resultFeatureComesWith } from "@/modules/entitlements";
import { attemptResult, type ReadingResult } from "@/modules/results";

import { currentUser } from "../../../_server/accounts";
import { ResultView } from "./_parts/result-view";
import { WritingResultView } from "./_parts/writing-result";
import type { ResultShown } from "./_parts/shown";

export const metadata: Metadata = { title: "Your Result · Solvix" };

/** The Tier each locked feature comes with, named from the Settings; asked only when locked. */
async function comesWith(result: ReadingResult): Promise<ResultShown["comesWith"]> {
  const db = getDatabase();
  const [band, explanations] = await Promise.all([
    result.locked.band ? resultFeatureComesWith(db, "bandScore") : null,
    result.locked.explanations ? resultFeatureComesWith(db, "explanations") : null,
  ]);
  return { band, explanations };
}

/**
 * A Result (ticket 23; stories 118 to 126, 135, 136, 138 and 273; Writing, ticket 27: stories 120
 * and 127): built on the server from the
 * Attempt, the entitlement copied when it started and the Test Kind, never the Student's Tier
 * today. Only the Student's own Attempt; anyone else's is "not found"; one still running goes
 * back to the test.
 */
export default async function ResultPage({
  params,
}: Readonly<{ params: Promise<{ attemptId: string }> }>): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) notFound();
  const { attemptId } = await params;
  const result = await attemptResult(getDatabase(), { studentId: user.id, attemptId });
  if (result === null) notFound();
  if (result.state === "running") redirect(`/attempts/${result.attemptId}`);
  if (result.module === "writing") return <WritingResultView result={result} />;
  const [goal, locked] = await Promise.all([
    studentGoal(getDatabase(), user.id),
    comesWith(result),
  ]);
  return <ResultView shown={{ result, target: goal?.targetBand ?? null, comesWith: locked }} />;
}
