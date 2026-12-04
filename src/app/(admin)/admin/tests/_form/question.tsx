"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import {
  changeQuestionFields,
  copyQuestion,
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
};

const PROMPT_LABEL: Readonly<Record<WorkGroup["type"], string>> = {
  multiple_choice: "Question",
  true_false_not_given: "Statement",
  yes_no_not_given: "Statement",
  matching_headings: "Paragraph",
  sentence_completion: "Sentence, with ____ where the gap is",
  summary_completion: "",
};

function Prompt({ at, group, question, number }: Readonly<QuestionRowProps>): ReactNode {
  const { edit } = useForm();
  if (group.type === "summary_completion" || group.type === "matching_headings") return null;
  return (
    <TextBox
      label={PROMPT_LABEL[group.type]}
      aria-label={`${PROMPT_NAME[group.type]} of question ${String(number)}`}
      rows={1}
      value={question.prompt}
      onText={(prompt) => {
        edit((work) => changeQuestionFields(work, at, { prompt }));
      }}
    />
  );
}

function OwnFields(props: Readonly<QuestionRowProps>): ReactNode {
  const { group } = props;
  if (group.type === "multiple_choice") return <OptionsField {...props} />;
  if (group.type === "true_false_not_given" || group.type === "yes_no_not_given")
    return <FixedChoices {...props} choices={choicesOf(group.type)} />;
  if (group.type === "matching_headings")
    return (
      <HeadingAnswer {...props} paragraphs={props.paragraphs} headings={group.headings.length} />
    );
  return <AcceptedAnswers {...props} />;
}

function hasReasons(question: WorkQuestion): boolean {
  return (
    question.options.some((option) => option.whyNot.trim() !== "") ||
    Object.values(question.whyNot).some((reason) => reason.trim() !== "")
  );
}

/** Why the other choices are wrong: folded, open when one is written (README 7.2). */
function WhyNot(props: Readonly<QuestionRowProps>): ReactNode {
  const { group, question } = props;
  const fixed = group.type === "true_false_not_given" || group.type === "yes_no_not_given";
  if (group.type !== "multiple_choice" && !fixed) return null;
  return (
    <details className={styles["fold"]} open={hasReasons(question)}>
      <summary>
        Why the other choices are wrong{" "}
        <span className={styles["hint"]}>(optional, shown to Max)</span>
      </summary>
      <div className={styles["foldBody"]}>
        {fixed ? (
          <FixedReasons {...props} choices={choicesOf(group.type)} />
        ) : (
          <OptionReasons {...props} />
        )}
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
  const movable = group.type !== "summary_completion";
  return (
    <div className={styles["questionHead"]}>
      <span className={styles["number"]}>{number}</span>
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
