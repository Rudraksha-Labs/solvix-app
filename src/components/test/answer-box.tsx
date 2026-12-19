import type { ReactNode } from "react";

import { wordCount } from "@/lib/test-format";

import styles from "./answer-box.module.css";
import { GapField } from "./gap-field";

/**
 * A typed answer in a box of its own under its question (ticket 08; spec stories 59 to 61 and 67):
 * Short Answer and a diagram's labels. When the answer has more words than the group's limit, a
 * line under it says so, in words, without stopping the Student (DS-4): the marker counts the
 * words the same way (`wordCount`), and such an answer is marked wrong (decision 104).
 */

const NUMBER_WORDS = ["one", "two", "three", "four", "five"] as const;

/** "This answer has 4 words; the limit is three." */
export function overLimitWords(count: number, limit: number): string {
  const most = NUMBER_WORDS[limit - 1] ?? String(limit);
  return `This answer has ${String(count)} words; the limit is ${most}. Over the limit, it is marked wrong.`;
}

type AnswerBoxProps = {
  readonly number: number;
  readonly value: string | undefined;
  readonly limit: number | null;
  readonly onAnswer: (number: number, value: string) => void;
};

export function AnswerBox({ number, value, limit, onAnswer }: AnswerBoxProps): ReactNode {
  const count = wordCount((value ?? "").trim());
  return (
    <>
      <GapField number={number} value={value} onAnswer={onAnswer} wide />
      <p className={styles["over"]} role="status">
        {limit !== null && count > limit ? overLimitWords(count, limit) : ""}
      </p>
    </>
  );
}
