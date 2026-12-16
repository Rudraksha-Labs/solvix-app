import type {
  FormKind,
  FormModule,
  FormType,
  Work,
  WorkGroup,
  WorkPart,
  WorkPassage,
  WorkQuestion,
  WorkTask,
} from "./work";

/**
 * What the form starts with (story 215): a new Test of the chosen Module and Test Kind with as
 * many passages, parts or tasks as its rule has, and a new group, question, passage, part or task
 * as the Admin adds it. The rule of a Module Mock is the real exam's (README section 11).
 */

/** The rule each Module Mock follows, as the form says it. */
export const MODULE_RULES = {
  reading: {
    sections: 3,
    questions: 40,
    minutes: 60,
    words: "3 passages and 40 questions in 60 minutes",
  },
  listening: { sections: 4, questions: 40, minutes: 40, words: "4 parts and 40 questions" },
  writing: { sections: 2, questions: null, minutes: 60, words: "Task 1 and Task 2 in 60 minutes" },
} as const;

/** The longest an Express Mock may be (README section 11). */
export const EXPRESS_MINUTES_MAX = 15;

/** The instruction a new group of each type starts with; the Admin may change it. */
export const INSTRUCTIONS: Readonly<Record<FormType, string>> = {
  multiple_choice: "Choose the correct letter, A, B, C or D.",
  true_false_not_given:
    "Do the following statements agree with the information in the passage? Choose TRUE, FALSE or NOT GIVEN.",
  yes_no_not_given:
    "Do the following statements agree with the views of the writer? Choose YES, NO or NOT GIVEN.",
  matching_headings: "Choose the correct heading for each paragraph from the list of headings.",
  sentence_completion:
    "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
  summary_completion:
    "Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
  matching_information:
    "Which paragraph contains the following information? Write the correct letter. You may use any letter more than once.",
  matching_features:
    "Match each statement with the correct item from the list. You may use any letter more than once.",
  short_answer:
    "Answer the questions below. Choose NO MORE THAN THREE WORDS from the passage for each answer.",
  table_completion: "Complete the table below. Write ONE WORD ONLY for each answer.",
  flow_chart_completion: "Complete the flow chart below. Write ONE WORD ONLY for each answer.",
  map_labelling: "Label the map below. Choose the correct letter, A to E.",
  diagram_label_completion:
    "Label the diagram below. Choose ONE WORD ONLY from the passage for each answer.",
};

/** The word limit a new group starts with, as its instruction says; null where it has none. */
const WORD_LIMITS: Readonly<Partial<Record<FormType, number>>> = {
  sentence_completion: 2,
  summary_completion: 2,
  short_answer: 3,
  diagram_label_completion: 1,
  table_completion: 1,
  flow_chart_completion: 1,
};

const MATCHING: readonly FormType[] = [
  "matching_information",
  "matching_features",
  "map_labelling",
];

/** The groups whose gaps sit in the group's own text, with no question of their own yet. */
const TEXT_GAPS: readonly FormType[] = [
  "summary_completion",
  "table_completion",
  "flow_chart_completion",
];

function optionsFor(type: FormType): string[] {
  if (type === "matching_features") return ["", "", ""];
  return type === "map_labelling" ? ["", "", "", "", ""] : [];
}

/** A new question of this type: a Multiple Choice question starts with four empty options. */
export function newQuestion(type: FormType): WorkQuestion {
  const option = { text: "", whyNot: "" };
  return {
    prompt: "",
    options: type === "multiple_choice" ? [option, option, option, option] : [],
    answers: [],
    explanation: "",
    source: "",
    whyNot: {},
  };
}

/**
 * A new group of this type, with one question (a summary starts with its text and no gaps); a
 * Matching Features group with a list of three, and matching letters that may be used again.
 */
export function newGroup(type: FormType): WorkGroup {
  return {
    type,
    instruction: INSTRUCTIONS[type],
    wordLimit: WORD_LIMITS[type] ?? null,
    text: "",
    headings: type === "matching_headings" ? ["", "", "", ""] : [],
    options: optionsFor(type),
    optionsReusable: MATCHING.includes(type) ? type !== "map_labelling" : null,
    image: "",
    choose: 1,
    wordList: [],
    table:
      type === "table_completion" ? { head: ["", ""], rows: [["", ""]] } : { head: [], rows: [] },
    steps: type === "flow_chart_completion" ? ["", ""] : [],
    questions: TEXT_GAPS.includes(type) ? [] : [newQuestion(type)],
  };
}

export function newPassage(): WorkPassage {
  return { title: "", paragraphs: [""], groups: [] };
}

export function newPart(): WorkPart {
  return { from: "", to: "", groups: [] };
}

/** A new task: Task 1 first, Task 2 second, each with the real exam's minimum in a Module Mock. */
export function newTask(place: number, kind: FormKind): WorkTask {
  const task = place === 1 ? 2 : 1;
  const minimum = task === 1 ? 150 : 250;
  return {
    task,
    text: "",
    image: "",
    minWords: kind === "module" ? minimum : null,
    modelAnswer: "",
  };
}

/** A new Listening Test from the form: its Test Kind open, one part to add up to four. */
export function blankListening(): Work {
  const work = blankWork("listening", "express");
  return work.module === "listening" ? { ...work, kindOpen: true } : work;
}

function count(kind: FormKind, module: FormModule): number {
  return kind === "module" ? MODULE_RULES[module].sections : 1;
}

function minutesFor(kind: FormKind, module: FormModule): number {
  if (kind === "module") return MODULE_RULES[module].minutes;
  return module === "writing" ? 15 : 10;
}

/** A new Test of this Module and Test Kind, as the form opens it. */
export function blankWork(module: FormModule, kind: FormKind): Work {
  const top = { kind, title: "", minutes: minutesFor(kind, module) };
  const places = Array.from({ length: count(kind, module) }, (_, place) => place);
  if (module === "reading") return { module, ...top, passages: places.map(newPassage) };
  if (module === "listening")
    return {
      module,
      ...top,
      minutes: null,
      recording: { source: "youtube", audio: "", youtube: "" },
      parts: places.map(newPart),
    };
  return { module, ...top, tasks: places.map((place) => newTask(place, kind)) };
}
