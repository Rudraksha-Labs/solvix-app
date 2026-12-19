import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { mayStartTests } from "@/modules/accounts";
import { attemptDiagrams, startFacts } from "@/modules/attempts";
import { fileStorage } from "@/modules/files";
import {
  attemptResult,
  resultHistory,
  type ReadingResult,
  type WritingResult,
} from "@/modules/results";

import { requireStudent } from "../../../_server/student";
import { HelpSpot } from "../../_help/help-context";
import { RetakeComparison, RetakeOffer } from "./_parts/retake";
import { ResultView } from "./_parts/result-view";
import { readingShown, writingShown } from "./_parts/shown-load";
import { WritingResultView } from "./_parts/writing-result";

export const metadata: Metadata = { title: "Your Result | Solvix" };

type Student = Awaited<ReturnType<typeof requireStudent>>;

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
  const user = await requireStudent();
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
  return (
    <>
      <HelpSpot attemptId={result.attemptId} />
      <WritingResultView result={result} shown={shown} retake={retake} />
    </>
  );
}

async function ReadingPage({
  student,
  result,
}: Readonly<{ student: Student; result: ReadingResult }>) {
  const [shown, retake, diagrams] = await Promise.all([
    readingShown(result, student.id),
    retakeOf(student, result),
    attemptDiagrams(
      getDatabase(),
      { studentId: student.id, attemptId: result.attemptId, at: new Date() },
      fileStorage(),
    ),
  ]);
  return (
    <>
      <HelpSpot attemptId={result.attemptId} questions={result.questions.length} />
      <ResultView shown={{ ...shown, diagrams }} retake={retake} />
    </>
  );
}
