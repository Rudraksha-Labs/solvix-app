import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { openAttempt } from "@/modules/attempts";
import { fileStorage } from "@/modules/files";

import { requireStudent } from "../../../_server/student";
import { chooseTheme } from "../../../theme-actions";
import { TestFrame } from "./_parts/test-frame";
import {
  cancelMyAttempt,
  holdMyRecording,
  releaseMyRecording,
  reportMyRecording,
  saveMyAnswers,
  saveMyWriting,
  startMyRecording,
  submitMyAttempt,
} from "./actions";

export const metadata: Metadata = { title: "Test in progress | Solvix" };

/**
 * A running test (ticket 19; stories 72 to 82; Listening, ticket 25: stories 97 to 108; Writing,
 * ticket 27: stories 109 to 117). The server opens the Student's own Attempt with
 * its answers, its deadline and the server's time (ADR 0004), and the Test as its sheet, never
 * its answers (story 85). Anyone else's Attempt, or an unknown one, is "not found"; a submitted
 * one, or one whose time ran out, goes to its plain list of right and wrong.
 */
export default async function AttemptPage({
  params,
}: Readonly<{ params: Promise<{ attemptId: string }> }>): Promise<ReactNode> {
  const user = await requireStudent();
  const { attemptId } = await params;
  const opened = await openAttempt(
    getDatabase(),
    { studentId: user.id, attemptId, at: new Date() },
    fileStorage(),
  );
  if (opened === null) notFound();
  if (opened.state === "submitted") redirect(`/results/${opened.attemptId}`);
  return (
    <TestFrame
      attempt={{
        attemptId: opened.attemptId,
        testId: opened.testId,
        title: opened.title,
        module: opened.module,
        minutes: opened.minutes,
        deadline: opened.deadline.getTime(),
        now: opened.now.getTime(),
        answers: opened.answers,
        sheet: opened.sheet,
        recording: opened.recording,
      }}
      save={opened.module === "writing" ? saveMyWriting : saveMyAnswers}
      submit={submitMyAttempt}
      recordingActions={{
        start: startMyRecording,
        report: reportMyRecording,
        cancel: cancelMyAttempt,
        hold: holdMyRecording,
        release: releaseMyRecording,
      }}
      chooseTheme={chooseTheme}
    />
  );
}
