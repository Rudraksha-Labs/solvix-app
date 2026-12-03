import { CircleCheck, CircleX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { getDatabase } from "@/lib/db";
import { attemptReview } from "@/modules/attempts";
import type { MarkedQuestion } from "@/modules/objective-marking";

import { currentUser } from "../../../_server/accounts";
import { KIND_NAMES, MODULE_NAMES } from "../../tests/_words/test-words";
import styles from "./review.module.css";
import { reasonWords, REVIEW, rightWords, submittedWords } from "./words";

export const metadata: Metadata = { title: "Your answers · Solvix" };

function Row({ question }: Readonly<{ question: MarkedQuestion }>): ReactNode {
  const Mark = question.right ? CircleCheck : CircleX;
  return (
    <li className={styles["row"]} data-right={question.right ? "true" : "false"}>
      <span className={styles["number"]}>{question.number}</span>
      <span className={styles["answer"]}>
        {question.answer === null ? REVIEW.none : `${REVIEW.yours} ${question.answer}`}
      </span>
      <span className={styles["mark"]}>
        <Mark aria-hidden="true" strokeWidth={2.4} />
        {question.right ? REVIEW.right : REVIEW.wrong}
      </span>
      {question.reason === null ? null : (
        <p className={styles["why"]}>{reasonWords(question.reason)}</p>
      )}
    </li>
  );
}

/**
 * After submitting (ticket 19): each question right or wrong, on a plain page, with the word
 * limit's reason under a gap answer that went over it (ticket 21, every Tier and kind). The Result itself,
 * with the correct answers and the Band Score, is ticket 23's. Only the Student's own Attempt;
 * anyone else's is "not found"; one still running goes back to the test.
 */
export default async function AttemptReviewPage({
  params,
}: Readonly<{ params: Promise<{ attemptId: string }> }>): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) notFound();
  const { attemptId } = await params;
  const review = await attemptReview(getDatabase(), { studentId: user.id, attemptId });
  if (review === null) notFound();
  if (review.state === "running") redirect(`/attempts/${review.attemptId}`);
  return (
    <section className={styles["page"]} aria-labelledby="page-title" data-m={review.module}>
      <div className={styles["head"]}>
        <ModuleChip module={review.module} />
        <p className={styles["kind"]}>
          {MODULE_NAMES[review.module]} · {KIND_NAMES[review.kind]}
        </p>
        <h1 id="page-title">{review.title}</h1>
        <p className={styles["line"]}>{submittedWords(review.submittedBy)}</p>
        <p className={styles["score"]}>{rightWords(review.right, review.total)}</p>
      </div>
      <ol className={styles["list"]} aria-label={REVIEW.listLabel}>
        {review.questions.map((question) => (
          <Row key={question.number} question={question} />
        ))}
      </ol>
      <Link className={styles["home"]} href="/">
        {REVIEW.home}
      </Link>
    </section>
  );
}
