"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import {
  numbersPerQuestion,
  changeQuestionFields,
  copyQuestion,
  letterAt,
  moveQuestion,
  removeQuestion,
  type QuestionAt,
  type WorkGroup,
  type WorkQuestion,
} from "@/lib/test-form";

import { AcceptedAnswers, HeadingAnswer } from "./answers";
import { Tools, TextBox, TextInput } from "./bits";
import { choicesOf, FixedChoices, FixedReasons, OptionReasons, OptionsField } from "./choices";
import { useForm } from "./form-context";
import styles from "./form.module.css";
import { LetterAnswer, LetterReasons, lettersOf, type Letter } from "./matching";

/**
 * One question as a row of its group (stories 216 to 218): its number, whether it is complete,
 * its own fields by Question Type, why the answer is right and where it is found (shown to Max),
 * and, folded, why the other choices are wrong.
 */

export type QuestionRowProps = {
  readonly at: QuestionAt;
  readonly group: WorkGroup;
  readonly question: WorkQuestion;
  readonly number: number;
  /** The passage's paragraphs, for Matching Headings; 0 in Listening. */
  readonly paragraphs: number;
  /** What the server last said is missing from this question. */
  readonly problems: readonly string[];
};

/** What the prompt is called in its field's name, read by a screen reader. */
const PROMPT_NAME: Readonly<Record<WorkGroup["type"], string>> = {
  multiple_choice: "The words",
  true_false_not_given: "The statement",
  yes_no_not_given: "The statement",
  matching_headings: "The paragraph",
  sentence_completion: "The sentence",
  summary_completion: "",
  matching_information: "The information",
  matching_features: "The statement",
  short_answer: "The question",
  diagram_label_completion: "The label",
  table_completion: "",
  flow_chart_completion: "",
  map_labelling: "The place",
};

const PROMPT_LABEL: Readonly<Record<WorkGroup["type"], string>> = {
  multiple_choice: "Question",
  true_false_not_given: "Statement",
  yes_no_not_given: "Statement",
  matching_headings: "Paragraph",
  sentence_completion: "Sentence, with ____ where the gap is",
  summary_completion: "",
  matching_information: "Information to find in a paragraph",
  matching_features: "Statement",
  short_answer: "Question",
  diagram_label_completion: "Label beside the answer box",
  table_completion: "",
  flow_chart_completion: "",
  map_labelling: "Place on the map",
};

/** What the field shows while it is empty. */
function placeholderOf(type: WorkGroup["type"], number: number): string | undefined {
  return type === "diagram_label_completion" ? `Label ${String(number)}` : undefined;
}

/** The Question Types whose gaps sit in the group's text, so their questions keep their order. */
const IN_TEXT = new Set<WorkGroup["type"]>([
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
]);

/** The Question Types whose questions are a gap in the group's text, or a paragraph to match. */
const NO_PROMPT = new Set<WorkGroup["type"]>([
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
  "matching_headings",
]);

function Prompt({ at, group, question, number }: Readonly<QuestionRowProps>): ReactNode {
  const { edit } = useForm();
  if (NO_PROMPT.has(group.type)) return null;
  return (
    <TextBox
      label={PROMPT_LABEL[group.type]}
      aria-label={`${PROMPT_NAME[group.type]} of question ${String(number)}`}
      rows={1}
      placeholder={placeholderOf(group.type, number)}
      value={question.prompt}
      onText={(prompt) => {
        edit((work) => changeQuestionFields(work, at, { prompt }));
      }}
    />
  );
}

/** The gap groups whose answers may be chosen from a word list (ticket 06). */
const WORDED = new Set<WorkGroup["type"]>([
  "sentence_completion",
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
]);

/** A word list's letters, each with its word. */
const wordLetters = (words: readonly string[]): readonly Letter[] =>
  words.map((word, index) => ({
    letter: letterAt(index),
    name: word.trim() === "" ? letterAt(index) : `${letterAt(index)}: ${word}`,
  }));

/** Matching Information and Matching Features: answered by a letter, with reasons by letter. */
const LETTERED = new Set<WorkGroup["type"]>(["matching_information", "matching_features"]);

function OwnFields(props: Readonly<QuestionRowProps>): ReactNode {
  const { group } = props;
  if (group.type === "multiple_choice") return <OptionsField {...props} choose={group.choose} />;
  if (WORDED.has(group.type) && group.wordList.length > 0)
    return <LetterAnswer {...props} letters={wordLetters(group.wordList)} />;
  if (group.type === "true_false_not_given" || group.type === "yes_no_not_given")
    return <FixedChoices {...props} choices={choicesOf(group.type)} />;
  if (group.type === "matching_headings")
    return (
      <HeadingAnswer {...props} paragraphs={props.paragraphs} headings={group.headings.length} />
    );
  if (LETTERED.has(group.type) || group.type === "map_labelling")
    return <LetterAnswer {...props} letters={lettersOf(group, props.paragraphs)} />;
  return <AcceptedAnswers {...props} />;
}

function hasReasons(question: WorkQuestion): boolean {
  return (
    question.options.some((option) => option.whyNot.trim() !== "") ||
    Object.values(question.whyNot).some((reason) => reason.trim() !== "")
  );
}

/** The reasons by the Question Type: by option, by fixed choice, or by letter. */
function Reasons(props: Readonly<QuestionRowProps>): ReactNode {
  const { group } = props;
  if (group.type === "multiple_choice") return <OptionReasons {...props} />;
  if (LETTERED.has(group.type))
    return <LetterReasons {...props} letters={lettersOf(group, props.paragraphs)} />;
  return <FixedReasons {...props} choices={choicesOf(group.type)} />;
}

const REASONED = new Set<WorkGroup["type"]>([
  "multiple_choice",
  "true_false_not_given",
  "yes_no_not_given",
  "matching_information",
  "matching_features",
]);

/** Why the other choices are wrong: folded, open when one is written (README 7.2, 7.5, 7.6). */
function WhyNot(props: Readonly<QuestionRowProps>): ReactNode {
  const { group, question } = props;
  if (!REASONED.has(group.type)) return null;
  return (
    <details className={styles["fold"]} open={hasReasons(question)}>
      <summary>
        Why the other choices are wrong{" "}
        <span className={styles["hint"]}>(optional, shown to Max)</span>
      </summary>
      <div className={styles["foldBody"]}>
        <Reasons {...props} />
      </div>
    </details>
  );
}

function WhyRight({ at, group, question, number }: Readonly<QuestionRowProps>): ReactNode {
  const { work, edit } = useForm();
  const heard = work.module === "listening";
  return (
    <div className={styles["fields"]} data-two="true">
      <TextBox
        label="Why this is right (shown to Max)"
        aria-label={`Why the answer to question ${String(number)} is right`}
        rows={2}
        value={question.explanation}
        onText={(explanation) => {
          edit((work) => changeQuestionFields(work, at, { explanation }));
        }}
      />
      {group.type === "matching_headings" ? null : (
        <TextInput
          label={
            heard ? "When the answer is heard (optional)" : "Where the answer is found (optional)"
          }
          aria-label={`${heard ? "When" : "Where"} the answer to question ${String(number)} is ${heard ? "heard" : "found"}`}
          placeholder={heard ? "A time, such as 1:25" : "Such as paragraph C"}
          maxLength={20}
          value={question.source}
          onText={(source) => {
            edit((work) => changeQuestionFields(work, at, { source }));
          }}
        />
      )}
    </div>
  );
}

function QuestionState({ problems }: Readonly<{ problems: readonly string[] }>): ReactNode {
  const [first] = problems;
  if (first === undefined)
    return (
      <span className={styles["status"]} data-k="ok">
        <CircleCheck aria-hidden="true" />
        Complete
      </span>
    );
  return (
    <span className={styles["status"]} data-k="warn">
      <CircleAlert aria-hidden="true" />
      {first.replace(/^Question \d+: /, "")}
    </span>
  );
}

function QuestionHead({ at, group, number, problems }: Readonly<QuestionRowProps>): ReactNode {
  const { edit } = useForm();
  const movable = !IN_TEXT.has(group.type);
  const last = number + numbersPerQuestion(group) - 1;
  return (
    <div className={styles["questionHead"]}>
      <span className={styles["number"]}>
        {last > number ? `${String(number)}–${String(last)}` : number}
      </span>
      <QuestionState problems={problems} />
      <Tools
        name={`question ${String(number)}`}
        index={at.question}
        count={group.questions.length}
        move={
          movable
            ? (by) => {
                edit((work) => moveQuestion(work, at, by));
              }
            : undefined
        }
        copy={
          movable
            ? () => {
                edit((work) => copyQuestion(work, at));
              }
            : undefined
        }
        remove={() => {
          edit((work) => removeQuestion(work, at));
        }}
      />
    </div>
  );
}

export function QuestionRow(props: Readonly<QuestionRowProps>): ReactNode {
  const { number } = props;
  return (
    <article
      className={styles["question"]}
      id={`question-${String(number)}`}
      tabIndex={-1}
      aria-label={`Question ${String(number)}`}
    >
      <QuestionHead {...props} />
      <Prompt {...props} />
      <OwnFields {...props} />
      <WhyRight {...props} />
      <WhyNot {...props} />
    </article>
  );
}
