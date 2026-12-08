import { Check, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import type { TestFile } from "@/lib/test-format";
import type { PictureAddress } from "@/modules/question-bank";

import styles from "./content.module.css";
import { FilePicture } from "./file-picture";
import {
  readableTest,
  type ReadableChoice,
  type ReadableGroup,
  type ReadableQuestion,
  type ReadableSection,
} from "./readable";
import { WritingContent } from "./writing-content";

/**
 * A Test's content in a readable form (ticket 18): each passage, part or task, its questions
 * with their accepted answers, explanations ("Why this is right") and the reasons a wrong choice
 * is wrong ("Why your answer is wrong"). For Admins only; every text is shown as typed. The
 * accepted answers stand out as green chips, the question in a heavier weight, and the reasons a
 * wrong answer is wrong stay quiet (owner, 6 December 2026).
 */

function Choices({ choices }: Readonly<{ choices: readonly ReadableChoice[] }>): ReactNode {
  if (choices.length === 0) return null;
  return (
    <ul className={styles["choices"]}>
      {choices.map((choice) => (
        <li key={choice.id} data-correct={choice.correct ? "true" : undefined}>
          <span>
            <b>{choice.id}</b> {choice.text}
            {choice.correct ? (
              <span className={styles["correct"]}>
                <CircleCheck aria-hidden="true" strokeWidth={2.4} />
                Correct
              </span>
            ) : null}
          </span>
          {choice.whyNot === null ? null : (
            <span className={styles["why"]}>Why your answer is wrong: {choice.whyNot}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Each accepted answer as a green chip with a tick. */
function Answers({ answers }: Readonly<{ answers: readonly string[] }>): ReactNode {
  return (
    <ul className={styles["answers"]} aria-label="Accepted answers">
      {answers.map((answer) => (
        <li key={answer}>
          <Check aria-hidden="true" strokeWidth={3} />
          {answer}
        </li>
      ))}
    </ul>
  );
}

function Question({ question }: Readonly<{ question: ReadableQuestion }>): ReactNode {
  return (
    <li className={styles["question"]}>
      <p className={styles["prompt"]}>
        <b className={styles["number"]}>{question.number}</b>
        <span>{question.prompt ?? `Gap ${String(question.number)}`}</span>
      </p>
      <Choices choices={question.choices} />
      <dl className={styles["facts"]}>
        <div>
          <dt>Accepted answers</dt>
          <dd>
            <Answers answers={question.answers} />
          </dd>
        </div>
        {question.source === null ? null : (
          <div>
            <dt>Where the answer is found</dt>
            <dd className={styles["source"]}>{question.source}</dd>
          </div>
        )}
        <div>
          <dt>Why this is right</dt>
          <dd>{question.explanation ?? "No explanation given."}</dd>
        </div>
        {question.whyNot.map((reason) => (
          <div key={reason} className={styles["whyNot"]}>
            <dt>Why your answer is wrong</dt>
            <dd>{reason}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

/** The pictures' short-lived addresses by file name. */
type Urls = ReadonlyMap<string, string>;

function Group({ group, urls }: Readonly<{ group: ReadableGroup; urls: Urls }>): ReactNode {
  return (
    <section className={styles["group"]}>
      <h4>{group.heading}</h4>
      <p className={styles["instruction"]}>{group.instruction}</p>
      {group.image === null ? null : (
        <FilePicture
          name={group.image}
          url={urls.get(group.image)}
          alt={`${group.heading}: ${group.image}`}
          caption="Preview: what Students see above the questions."
        />
      )}
      {group.lines.map((line, index) => (
        <p key={`${String(index)}-${line}`} className={styles["line"]}>
          {line}
        </p>
      ))}
      <Choices choices={group.choices} />
      <ol className={styles["questions"]}>
        {group.questions.map((question) => (
          <Question key={question.number} question={question} />
        ))}
      </ol>
    </section>
  );
}

function Section({ section, urls }: Readonly<{ section: ReadableSection; urls: Urls }>): ReactNode {
  return (
    <section className={styles["section"]}>
      <h3>{section.heading}</h3>
      {section.recording === null ? null : (
        <p className={styles["file"]}>Recording: {section.recording}</p>
      )}
      {section.image === null ? null : (
        <FilePicture
          name={section.image}
          url={urls.get(section.image)}
          alt={`${section.heading}: ${section.image}`}
          caption="Preview: what Students see with this part."
        />
      )}
      {section.paragraphs.map((paragraph, index) => (
        <p key={`${String(index)}-${paragraph.letter ?? ""}`} className={styles["paragraph"]}>
          {paragraph.letter === null ? null : (
            <b className={styles["letter"]}>{paragraph.letter}</b>
          )}
          <span>{paragraph.text}</span>
        </p>
      ))}
      {section.facts.map((fact) => (
        <p key={fact} className={styles["line"]}>
          {fact}
        </p>
      ))}
      {section.modelAnswer === null ? null : (
        <div className={styles["model"]}>
          <b>Model Answer</b>
          <p>{section.modelAnswer}</p>
        </div>
      )}
      {section.groups.map((group) => (
        <Group urls={urls} key={group.heading} group={group} />
      ))}
    </section>
  );
}

/** A Test's pictures come with their short-lived addresses (tickets 28 and 09). */
export function TestContent({
  test,
  pictures = [],
}: Readonly<{ test: TestFile; pictures?: readonly PictureAddress[] }>): ReactNode {
  const urls = new Map(pictures.map((picture) => [picture.name, picture.url]));
  return (
    <section className={styles["content"]} aria-labelledby="ts-content">
      <h2 id="ts-content">Content</h2>
      <p className={styles["hint"]}>
        {test.module === "writing"
          ? "With the Model Answers. Students see them only after the test."
          : "With the accepted answers. Students never see them while they take the Test."}
      </p>
      {test.module === "writing" ? (
        <WritingContent test={test} pictures={pictures} />
      ) : (
        readableTest(test).map((section) => (
          <Section key={section.heading} section={section} urls={urls} />
        ))
      )}
    </section>
  );
}
