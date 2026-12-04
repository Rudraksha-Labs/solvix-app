import { Check, X } from "lucide-react";
import type { ReactNode } from "react";

import { LockNote } from "@/components/ui/wrapped-piece";
import type { ReadingResult, ResultQuestion } from "@/modules/results";

import { reasonWords, RESULT, sourceWords } from "../words";
import styles from "./result.module.css";
import { staggered } from "./shown";

type Module = ReadingResult["module"];

/** "Why your answer is wrong" and "Why this is right", only where the Test wrote them (Max). */
function Why({
  question,
  module,
}: Readonly<{ question: ResultQuestion; module: Module }>): ReactNode {
  const { explanation, whyWrong } = question;
  if (explanation === null && whyWrong === null) return null;
  return (
    <dl className={styles["why"]}>
      {whyWrong === null ? null : (
        <div>
          <dt>{RESULT.whyWrong}</dt>
          <dd>{whyWrong}</dd>
        </div>
      )}
      {explanation === null ? null : (
        <div>
          <dt>{RESULT.whyRight}</dt>
          <dd>
            {explanation.text}
            {explanation.source === null ? null : (
              <span
                className={styles["source"]}
              >{` (${sourceWords(module, explanation.source)})`}</span>
            )}
          </dd>
        </div>
      )}
    </dl>
  );
}

function Given({ question }: Readonly<{ question: ResultQuestion }>): ReactNode {
  const Mark = question.right ? Check : X;
  return (
    <dd>
      <span className={styles["given"]} data-none={question.answer === null}>
        {question.answer ?? RESULT.none}
      </span>
      <span className={styles["verdict"]}>
        <Mark aria-hidden="true" strokeWidth={3.4} />
        {question.right ? RESULT.right : RESULT.wrong}
      </span>
    </dd>
  );
}

/** "Your answer" with Correct or Wrong, and "Correct answer" in green beside it (story 273). */
function Pairs({ question }: Readonly<{ question: ResultQuestion }>): ReactNode {
  return (
    <dl className={styles["pairs"]}>
      <div>
        <dt>{RESULT.yours}</dt>
        <Given question={question} />
      </div>
      <div>
        <dt>{RESULT.correct}</dt>
        <dd className={styles["correct"]}>{question.correctAnswer}</dd>
      </div>
    </dl>
  );
}

function Row({
  question,
  index,
  module,
  lockedWith,
}: Readonly<{
  question: ResultQuestion;
  index: number;
  module: Module;
  lockedWith: string | null;
}>): ReactNode {
  return (
    <li
      className={`${styles["row"] ?? ""} tick-in`}
      data-right={question.right}
      style={{ "--i": staggered(index) }}
    >
      <span className={styles["num"]}>
        <span className={styles["hidden"]}>Question </span>
        {question.number}
      </span>
      <div className={styles["rowBody"]}>
        <p className={styles["prompt"]}>{question.prompt}</p>
        <Pairs question={question} />
        {question.reason === null ? null : (
          <p className={styles["reason"]}>{reasonWords(question.reason)}</p>
        )}
        <Why question={question} module={module} />
        {lockedWith === null || question.right ? null : (
          <LockNote>{`See why with ${lockedWith}`}</LockNote>
        )}
      </div>
    </li>
  );
}

/**
 * Every question with the Student's answer, right or wrong, and the correct answer, on every
 * Tier and kind (stories 119 and 273): right in green and wrong in red, always with the word and
 * a mark; a wrong answer struck through with the correct one beside it. On Max, the Test's own
 * reasons; where explanations were not included, a way to the Tier that has them under each
 * wrong answer (story 136).
 */
export function ResultAnswers({
  result,
  explanationsWith,
}: Readonly<{ result: ReadingResult; explanationsWith: string | null }>): ReactNode {
  const lockedWith = result.locked.explanations ? explanationsWith : null;
  return (
    <section className={styles["card"]} aria-labelledby="answers-title">
      <h2 id="answers-title">{RESULT.answers}</h2>
      <ol className={styles["rows"]}>
        {result.questions.map((question, index) => (
          <Row
            key={question.number}
            question={question}
            index={index}
            module={result.module}
            lockedWith={lockedWith}
          />
        ))}
      </ol>
    </section>
  );
}
