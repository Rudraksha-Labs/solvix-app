"use client";

import { Check, TriangleAlert } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";

import { WRITING_MAX } from "@/lib/forms/attempts";
import { countWords, wordsAgainstMinimum } from "@/lib/writing";

import styles from "./writing-box.module.css";

/**
 * The box a Student writes in (ticket 27; stories 111, 114 and 115; design system 10.10
 * `.w-task`): the reading face at one size, a live word count against the task's minimum with a
 * thin meter and a tag ("12 to go", then "Minimum reached" with a tick). In a running test the
 * tag stays neutral, never green or red (2.5). The browser's spelling, grammar and correcting
 * help are off, and pasting or dropping text is refused with a short message, so what is marked
 * is what the Student wrote. Nothing moves (11.4).
 */

export const PASTE_REFUSED = "Pasting is switched off in a test. Type your answer.";
const MESSAGE_MS = 4000;

/** "120 of at least 150 words". */
export function countWordsLabel(words: number, minimum: number): string {
  return `${String(words)} of at least ${String(minimum)} words`;
}

/** The message after a refused paste or drop, put away after a few seconds. */
function useRefusal(): {
  readonly shown: boolean;
  readonly refuse: (event: SyntheticEvent) => void;
} {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  const refuse = (event: SyntheticEvent): void => {
    event.preventDefault();
    setShown(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setShown(false);
    }, MESSAGE_MS);
  };
  return { shown, refuse };
}

/**
 * The meter's fill, set on the element itself: the page's Content Security Policy refuses a
 * `style` attribute written by the server, so it is set once the page runs (0 until then).
 */
function useFill(share: number) {
  const fill = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    fill.current?.style.setProperty("--w", `${String(share * 100)}%`);
  }, [share]);
  return fill;
}

function WordCount({ text, minWords }: Readonly<{ text: string; minWords: number }>): ReactNode {
  const words = countWords(text);
  const against = wordsAgainstMinimum(words, minWords);
  const fill = useFill(against.share);
  return (
    <>
      <span className={styles["words"]}>{countWordsLabel(words, minWords)}</span>
      <span className={styles["tag"]} data-met={against.met}>
        {against.met ? <Check aria-hidden="true" strokeWidth={3} /> : null}
        {against.met ? "Minimum reached" : `${String(against.toGo)} to go`}
      </span>
      <div
        className={styles["meter"]}
        role="meter"
        aria-label="Words written against the minimum"
        aria-valuemin={0}
        aria-valuemax={minWords}
        aria-valuenow={Math.min(words, minWords)}
      >
        <i ref={fill} />
      </div>
    </>
  );
}

type WritingBoxProps = {
  readonly id: string;
  readonly label: string;
  readonly text: string;
  readonly minWords: number;
  readonly onChange: (text: string) => void;
  readonly onFocus?: () => void;
};

export function WritingBox(props: Readonly<WritingBoxProps>): ReactNode {
  const { shown, refuse } = useRefusal();
  return (
    <div className={styles["box"]}>
      <textarea
        id={props.id}
        className={styles["area"]}
        aria-label={props.label}
        value={props.text}
        maxLength={WRITING_MAX}
        placeholder="Type your answer here"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        onFocus={props.onFocus}
        onPaste={refuse}
        onDrop={refuse}
        onDragOver={refuse}
      />
      <div className={styles["count"]}>
        <WordCount text={props.text} minWords={props.minWords} />
        {shown ? (
          <p className={styles["message"]} role="alert">
            <TriangleAlert aria-hidden="true" strokeWidth={2.4} />
            {PASTE_REFUSED}
          </p>
        ) : null}
      </div>
    </div>
  );
}
