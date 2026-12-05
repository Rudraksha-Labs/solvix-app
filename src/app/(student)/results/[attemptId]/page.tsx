import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { mayStartTests, studentGoal } from "@/modules/accounts";
import { startFacts } from "@/modules/attempts";
import { resultFeatureComesWith } from "@/modules/entitlements";
import {
  attemptResult,
  resultHistory,
  type ReadingResult,
  type WritingResult,
} from "@/modules/results";

import { currentUser } from "../../../_server/accounts";
import { RetakeComparison, RetakeOffer } from "./_parts/retake";
import { ResultView } from "./_parts/result-view";
import { WritingResultView } from "./_parts/writing-result";
import type { ResultShown } from "./_parts/shown";
import type { WritingShown } from "./_parts/writing-shown";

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

/** A Writing Result's target and the Tiers its locked Marking parts come with (ticket 31). */
async function writingShown(result: WritingResult, studentId: string): Promise<WritingShown> {
  const db = getDatabase();
  const [goal, marking, details] = await Promise.all([
    studentGoal(db, studentId),
    result.locked.marking ? resultFeatureComesWith(db, "writingMarking") : null,
    result.locked.detailed ? resultFeatureComesWith(db, "writingDetails") : null,
  ]);
  return { target: goal?.targetBand ?? null, comesWith: { marking, details } };
}

type Student = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** Whether the Student may start this Test now: confirmed, allowed, and no test running. */
async function mayRetake(student: Student, testId: string, at: Date): Promise<boolean> {
  if (!mayStartTests(student).ok) return false;
  const facts = await startFacts(getDatabase(), { studentId: student.id, testId, at });
  return facts !== null && facts.decision.ok && facts.inProgress === null;
}

/**
 * A retake's pieces (ticket 35; story 140): the comparison with the time before, and "Take this
 * Test again" only when the Student may start it now.
 */
async function retakeOf(student: Student, result: { attemptId: string; testId: string }) {
  const at = new Date();
  const [history, again] = await Promise.all([
    resultHistory(getDatabase(), { studentId: student.id, attemptId: result.attemptId }, at),
    mayRetake(student, result.testId, at),
  ]);
  return {
    lead: history === null ? null : <RetakeComparison history={history} now={at} />,
    end: again ? <RetakeOffer testId={result.testId} /> : null,
  };
}

/**
 * A Result (ticket 23; stories 118 to 126, 135, 136, 138 and 273; Writing, ticket 27: stories 120
 * and 127; Writing Marking, ticket 31: stories 128 to 133 and 274): built on the server from the
 * Attempt, the entitlement copied when it started and the Test Kind, never the Student's Tier
 * today. A retake compares with the time before and offers to take the Test again (ticket 35). Only the Student's own Attempt; anyone else's is "not found"; one still running goes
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
  if (result.module === "writing") return <WritingPage student={user} result={result} />;
  return <ReadingPage student={user} result={result} />;
}

async function WritingPage({
  student,
  result,
}: Readonly<{ student: Student; result: WritingResult }>) {
  const [shown, retake] = await Promise.all([
    writingShown(result, student.id),
    retakeOf(student, result),
  ]);
  return <WritingResultView result={result} shown={shown} retake={retake} />;
}

async function ReadingPage({
  student,
  result,
}: Readonly<{ student: Student; result: ReadingResult }>) {
  const [goal, locked, retake] = await Promise.all([
    studentGoal(getDatabase(), student.id),
    comesWith(result),
    retakeOf(student, result),
  ]);
  return (
    <ResultView
      shown={{ result, target: goal?.targetBand ?? null, comesWith: locked }}
      retake={retake}
    />
  );
}
