"use client";

import { useState, type ReactNode } from "react";

import {
  FindParagraph,
  HeadingList,
  HeadingMenu,
  MovedLine,
  movedWords,
} from "@/components/test/heading-parts";
import { headingChanges, headingUse, movedFrom } from "@/components/test/headings";
import { Question } from "@/components/test/question";
import type { SheetGroup, SheetQuestion } from "@/modules/attempts";

import type { Answering } from "./question-groups";

/**
 * A Matching Headings group (ticket 22; story 94; prototype: Reading test): the list of headings,
 * then each paragraph's question with its menu, the way to its paragraph and, when a heading was
 * moved here from another paragraph, a line saying so. Choosing a heading used elsewhere moves it:
 * both answers are saved.
 */

type Moved = { readonly number: number; readonly words: string } | null;
type GroupProps = { readonly group: SheetGroup } & Answering;
type RowProps = GroupProps & {
  readonly question: SheetQuestion;
  readonly moved: Moved;
  readonly choose: (number: number, heading: string) => void;
};

function HeadingRow({ group, question, moved, choose, ...answering }: RowProps): ReactNode {
  const number = question.number;
  return (
    <Question
      number={number}
      prompt={question.prompt}
      flagged={answering.flagged.has(number)}
      onFlag={answering.onFlag}
    >
      <HeadingMenu
        number={number}
        headings={group.headings ?? []}
        chosen={answering.answers[number] ?? ""}
        use={headingUse(group.questions, answering.answers)}
        onChoose={(heading) => {
          choose(number, heading);
        }}
      />
      {question.paragraph === null ? null : (
        <FindParagraph letter={question.paragraph} onFind={answering.findParagraph} />
      )}
      <MovedLine words={moved?.number === number ? moved.words : ""} />
    </Question>
  );
}

export function HeadingGroup({ group, ...answering }: GroupProps): ReactNode {
  const [moved, setMoved] = useState<Moved>(null);
  const choose = (number: number, heading: string): void => {
    const from = movedFrom(number, heading, group.questions, answering.answers);
    setMoved(from === null ? null : { number, words: movedWords(heading, from) });
    for (const change of headingChanges(number, heading, group.questions, answering.answers))
      answering.onAnswer(change.number, change.value);
  };
  return (
    <>
      <HeadingList
        headings={group.headings ?? []}
        use={headingUse(group.questions, answering.answers)}
      />
      {group.questions.map((question) => (
        <HeadingRow
          key={question.number}
          group={group}
          question={question}
          moved={moved}
          choose={choose}
          {...answering}
        />
      ))}
    </>
  );
}
