import { z } from "zod";

import { isNotObject, list, problem, strict, text, whole } from "./fields";
import {
  answersFromIds,
  chooseRules,
  gapRules,
  moreItemsThanQuestions,
  reasonsFromIds,
  wordRules,
} from "./group-rules";
import { mediaName } from "./media";
import {
  choiceList,
  choiceQuestion,
  flowChartQuestion,
  headingQuestion,
  letterQuestion,
  promptQuestion,
  summaryQuestion,
  tableQuestion,
  sentenceQuestion,
  trueFalseQuestion,
  yesNoQuestion,
} from "./questions";
import { QUESTION_TYPE_IDS, QUESTION_TYPES, type QuestionType } from "./words";

/**
 * Question groups (README section 7): a few questions of one Question Type under one
 * instruction. One schema per Question Type; a field that belongs to another type is refused
 * with the type's name.
 */

const GROUP_FIELDS = [
  "type",
  "instruction",
  "wordLimit",
  "text",
  "table",
  "steps",
  "image",
  "headings",
  "options",
  "optionsReusable",
  "wordList",
  "choose",
  "questions",
] as const;

function misplacedFor(type: QuestionType): Record<string, string> {
  return Object.fromEntries(
    GROUP_FIELDS.map((field) => [field, `"${field}" does not belong to ${type}`]),
  );
}

function questions<T extends z.ZodType>(question: T): z.ZodArray<T> {
  return list(question, 1, '"questions" must be a list with at least one question');
}

/** A group's own fields: its type, its instruction and its questions, then what the type adds. */
function group<T extends QuestionType, S extends Readonly<Record<string, z.ZodType>>>(
  type: T,
  shape: S,
) {
  return strict(
    { type: z.literal(type), instruction: text("instruction"), ...shape },
    { misplaced: misplacedFor(type), allowed: GROUP_FIELDS },
  );
}

const wordLimit = whole(
  1,
  5,
  '"wordLimit" is needed: a whole number from 1 to 5 (or give a "wordList" to choose from)',
).optional();
const wordList = choiceList("wordList", 3, 3).optional();
const optionsReusable = z.boolean({ error: '"optionsReusable" must be true or false' }).optional();
const imageFor = (type: QuestionType): z.ZodType<string> =>
  mediaName(
    "image",
    "the image",
    `${type} needs an "image": the diagram, plan or map, by file name`,
  );

const TABLE = '"table" must be {"head": [column titles], "rows": [[cells], ...]}';
const table = z
  .strictObject(
    {
      head: z.array(z.string({ error: TABLE }), { error: TABLE }),
      rows: list(z.array(z.string({ error: TABLE }), { error: TABLE }), 1, TABLE),
    },
    { error: TABLE },
  )
  .superRefine((value, context) => {
    value.rows.forEach((row, index) => {
      if (row.length !== value.head.length)
        problem(
          context,
          [],
          `table row ${String(index + 1)} must have ${String(value.head.length)} cells of text, like the head`,
        );
    });
  });

const STEPS = '"steps" must be a list of at least two steps of text, in order';
const steps = list(
  z.string({ error: STEPS }).refine((step) => step.trim() !== "", STEPS),
  2,
  STEPS,
);

const multipleChoice = group("multiple_choice", {
  choose: whole(1, 3, '"choose" must be 1, 2 or 3: how many options the Student picks').optional(),
  questions: questions(choiceQuestion),
}).superRefine(chooseRules);

const trueFalse = group("true_false_not_given", { questions: questions(trueFalseQuestion) });
const yesNo = group("yes_no_not_given", { questions: questions(yesNoQuestion) });

const headings = group("matching_headings", {
  headings: choiceList("headings", 3, 6),
  questions: questions(headingQuestion),
}).superRefine((value, context) => {
  answersFromIds(
    value.questions,
    value.headings.map((item) => item.id),
    context,
  );
  moreItemsThanQuestions(value.headings, value.questions, "headings", context);
});

/** The choices are the passage's paragraph letters, checked by the passage (7.5). */
const information = group("matching_information", {
  optionsReusable,
  questions: questions(letterQuestion),
});

const features = group("matching_features", {
  options: choiceList("options", 3, 3),
  optionsReusable,
  questions: questions(letterQuestion),
}).superRefine((value, context) => {
  const ids = value.options.map((item) => item.id);
  answersFromIds(value.questions, ids, context);
  reasonsFromIds(value.questions, ids, context);
});

const endings = group("matching_sentence_endings", {
  options: choiceList("options", 3, 3),
  questions: questions(promptQuestion),
}).superRefine((value, context) => {
  answersFromIds(
    value.questions,
    value.options.map((item) => item.id),
    context,
  );
  moreItemsThanQuestions(value.options, value.questions, "endings", context);
});

const map = group("map_labelling", {
  image: imageFor("map_labelling"),
  optionsReusable,
  options: choiceList("options", 3, 3, false),
  questions: questions(promptQuestion),
}).superRefine((value, context) => {
  answersFromIds(
    value.questions,
    value.options.map((item) => item.id),
    context,
  );
});

const sentence = group("sentence_completion", {
  wordLimit,
  wordList,
  questions: questions(sentenceQuestion),
}).superRefine(wordRules);

const summary = group("summary_completion", {
  wordLimit,
  wordList,
  text: text("text"),
  questions: questions(summaryQuestion),
}).superRefine((value, context) => {
  wordRules(value, context);
  gapRules(value.text, value.questions, context);
});

const tableGroup = group("table_completion", {
  wordLimit,
  wordList,
  table,
  questions: questions(tableQuestion),
}).superRefine((value, context) => {
  wordRules(value, context);
  gapRules([...value.table.head, ...value.table.rows.flat()].join(" "), value.questions, context);
});

const flowChart = group("flow_chart_completion", {
  wordLimit,
  wordList,
  steps,
  questions: questions(flowChartQuestion),
}).superRefine((value, context) => {
  wordRules(value, context);
  gapRules(value.steps.join(" "), value.questions, context);
});

const diagram = group("diagram_label_completion", {
  wordLimit,
  image: imageFor("diagram_label_completion"),
  questions: questions(promptQuestion),
}).superRefine(wordRules);

const shortAnswer = group("short_answer", {
  wordLimit,
  questions: questions(promptQuestion),
}).superRefine(wordRules);

const TYPE_WORDS = `"type" must be one of: ${QUESTION_TYPE_IDS.join(", ")}`;

/** One question group of any Question Type. */
export const groupSchema = z.discriminatedUnion(
  "type",
  [
    multipleChoice,
    trueFalse,
    yesNo,
    headings,
    information,
    features,
    endings,
    map,
    sentence,
    summary,
    tableGroup,
    flowChart,
    diagram,
    shortAnswer,
  ],
  {
    error: (issue) => (isNotObject(issue.input) ? "must be an object written in { }" : TYPE_WORDS),
  },
);

export type QuestionGroup = z.infer<typeof groupSchema>;

/** The groups of a passage or a part. */
export const groupsSchema = list(
  groupSchema,
  1,
  '"groups" must be a list with at least one question group',
);

/** Whether a Question Type may be used in this Module (README section 7, the table). */
export function typeFits(type: QuestionType, module: "reading" | "listening"): boolean {
  return QUESTION_TYPES[type].modules.some((allowed) => allowed === module);
}
