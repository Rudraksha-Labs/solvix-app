import type { KeyboardEvent, ReactNode } from "react";

import { segmentsOf, type Highlight } from "./highlights";
import styles from "./passage-text.module.css";

/**
 * A Reading passage (stories 86 and 88; design system 10.10 `.passage`): its title and lettered
 * paragraphs at one comfortable reading size, with no text size buttons (decision 76), and the
 * Student's highlights drawn in. Pressing a highlight removes it; while Highlight is on, each is
 * also a button the keyboard reaches. Text is shown as typed (DS-23).
 */

export type PassageShown = {
  readonly title: string;
  readonly paragraphs: readonly { readonly letter: string | null; readonly text: string }[];
};

type PassageTextProps = {
  readonly passage: PassageShown;
  /** The passage's place in the Test, from 0. */
  readonly index: number;
  readonly highlights: readonly Highlight[];
  readonly highlighting: boolean;
  readonly onRemove: (stretch: Highlight) => void;
};

export const REMOVE_TITLE = "Press to remove this highlight";

type MarkProps = {
  readonly text: string;
  readonly stretch: Highlight;
  readonly highlighting: boolean;
  readonly onRemove: (stretch: Highlight) => void;
};

function Mark({ text, stretch, highlighting, onRemove }: MarkProps): ReactNode {
  const remove = (): void => {
    onRemove(stretch);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    remove();
  };
  if (!highlighting)
    return (
      <mark title={REMOVE_TITLE} onClick={remove}>
        {text}
      </mark>
    );
  return (
    <mark
      title={REMOVE_TITLE}
      role="button"
      tabIndex={0}
      aria-label={`Remove the highlight on “${text}”`}
      onClick={remove}
      onKeyDown={onKey}
    >
      {text}
    </mark>
  );
}

type ParagraphProps = Omit<PassageTextProps, "passage"> & {
  readonly paragraph: PassageShown["paragraphs"][number];
  readonly at: number;
};

function Paragraph({ paragraph, at, index, highlights, ...marking }: ParagraphProps): ReactNode {
  const own = highlights.filter((one) => one.passage === index && one.paragraph === at);
  return (
    <p>
      <b>{paragraph.letter}</b>
      <span data-passage={index} data-paragraph={at}>
        {segmentsOf(paragraph.text, own).map((piece) =>
          piece.mark === null ? (
            piece.text
          ) : (
            <Mark key={piece.mark.from} text={piece.text} stretch={piece.mark} {...marking} />
          ),
        )}
      </span>
    </p>
  );
}

export function PassageText({ passage, ...rest }: PassageTextProps): ReactNode {
  return (
    <article className={styles["passage"]} aria-label={`Passage ${String(rest.index + 1)}`}>
      <h2>{passage.title}</h2>
      {passage.paragraphs.map((paragraph, at) => (
        <Paragraph key={String(at)} paragraph={paragraph} at={at} {...rest} />
      ))}
    </article>
  );
}
