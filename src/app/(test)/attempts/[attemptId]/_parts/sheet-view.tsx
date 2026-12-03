import type { ReactNode } from "react";

import { ChoiceOptions } from "@/components/test/choice-options";
import type { ReadingSheet, SheetGroup, SheetPassage } from "@/modules/attempts";

import styles from "./frame.module.css";
import { groupHeading, NOT_SHOWN_YET } from "./words";

/**
 * The Test on a plain screen (ticket 19): each passage with its lettered paragraphs, then its
 * question groups under their instructions. Multiple Choice is the first Question Type with its
 * screen part; the proper Reading screen is ticket 20's. All text is shown as typed (DS-23).
 */

type Answering = {
  readonly answers: Readonly<Record<number, string>>;
  readonly onAnswer: (number: number, value: string) => void;
};

function Group({ group, answers, onAnswer }: Readonly<{ group: SheetGroup } & Answering>) {
  const numbers = group.questions.map((question) => question.number);
  return (
    <section className={styles["group"]} aria-label={groupHeading(numbers, group.type)}>
      <h3>{groupHeading(numbers, group.type)}</h3>
      <p className={styles["instruction"]}>{group.instruction}</p>
      {group.type === "multiple_choice" ? (
        group.questions.map((question) => (
          <ChoiceOptions
            key={question.number}
            number={question.number}
            prompt={question.prompt ?? ""}
            options={question.options ?? []}
            chosen={answers[question.number]}
            onChoose={(id) => {
              onAnswer(question.number, id);
            }}
          />
        ))
      ) : (
        <p className={styles["later"]}>{NOT_SHOWN_YET}</p>
      )}
    </section>
  );
}

function Passage({
  passage,
  index,
  ...answering
}: Readonly<{ passage: SheetPassage; index: number } & Answering>): ReactNode {
  return (
    <div className={styles["part"]}>
      <article className={styles["passage"]} aria-label={`Passage ${String(index + 1)}`}>
        <h2>{passage.title}</h2>
        {passage.paragraphs.map((paragraph, at) => (
          <p key={paragraph.letter ?? String(at)}>
            <b>{paragraph.letter}</b>
            <span>{paragraph.text}</span>
          </p>
        ))}
      </article>
      {passage.groups.map((group) => (
        <Group key={group.questions[0]?.number ?? group.instruction} group={group} {...answering} />
      ))}
    </div>
  );
}

export function SheetView({
  sheet,
  ...answering
}: Readonly<{ sheet: ReadingSheet } & Answering>): ReactNode {
  return (
    <div className={styles["sheet"]}>
      {sheet.passages.map((passage, index) => (
        <Passage
          key={passage.title + String(index)}
          passage={passage}
          index={index}
          {...answering}
        />
      ))}
    </div>
  );
}
