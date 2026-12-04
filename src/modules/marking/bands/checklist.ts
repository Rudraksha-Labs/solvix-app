/**
 * The checklist (ticket 31; spec, Writing Marking; ADR 0006): for each Criterion, two yes or no
 * questions at each level from 4 to 9, written in Solvix's own words from the public band
 * descriptors. A yes is always the better answer. The AI answers them; code turns the answers
 * into bands (`rules.ts`). Changing a question means a new `CHECKLIST_VERSION` (steady.ts).
 */

export const CHECKLIST_LEVELS = [4, 5, 6, 7, 8, 9] as const;
export type ChecklistLevel = (typeof CHECKLIST_LEVELS)[number];

/** A Criterion's place in `WRITING_CRITERIA`: the task's own, then Coherence and Cohesion, ... */
export type CriterionIndex = 0 | 1 | 2 | 3;

export type ChecklistQuestion = {
  readonly id: string;
  readonly criterion: CriterionIndex;
  readonly level: ChecklistLevel;
  readonly text: string;
};

/** Two questions for each level, 4 to 9, in order. */
type Ladder = readonly (readonly [string, string])[];

const TASK_ACHIEVEMENT: Ladder = [
  [
    "Does the answer attempt the task, at least in part?",
    "Is the answer mostly about what the task gives, rather than something else?",
  ],
  [
    "Does the answer report some of the main features or points the task asks for?",
    "Is some detail given, even if parts of it are missing or not accurate?",
  ],
  [
    "Does the answer cover what the task asks for, with the key features or points shown?",
    "Does the answer make its overall point or purpose clear, such as an overview of the main trends or the reason for a letter?",
  ],
  [
    "Does the answer cover every part of the task?",
    "Are the key features or points picked out clearly and supported with suitable detail?",
  ],
  [
    "Are the key features or points well chosen, fully covered and accurate?",
    "Is the detail relevant throughout, with nothing important left out or wrong?",
  ],
  [
    "Does the answer meet every demand of the task fully and precisely?",
    "Is every key feature or point fully extended and well supported, with no lapses?",
  ],
];

const TASK_RESPONSE: Ladder = [
  [
    "Does the answer respond to the question, at least in part?",
    "Does the answer give at least some ideas about the topic?",
  ],
  [
    "Does the answer deal with the main part of the question, even if not all of it?",
    "Can the writer's position be seen, even if it is not always clear?",
  ],
  [
    "Does the answer deal with every part of the question, even if some parts more fully than others?",
    "Are the main ideas relevant and supported, even if some are not developed enough?",
  ],
  [
    "Does the answer state a clear position and keep to it throughout?",
    "Are the main ideas extended and supported with reasons or examples?",
  ],
  [
    "Does the answer deal with every part of the question well?",
    "Are the ideas well developed and supported, with only rare lapses?",
  ],
  [
    "Does the answer deal fully with every part of the question?",
    "Is the position fully developed, with ideas extended and supported throughout?",
  ],
];

const COHERENCE: Ladder = [
  [
    "Can the answer be followed, even if the order of ideas is not always clear?",
    "Is some linking between sentences attempted?",
  ],
  [
    "Is there some overall order to the ideas?",
    "Are linking words used, even if some are wrong or used too often?",
  ],
  [
    "Are the information and ideas arranged so that the answer moves forward as a whole?",
    "Are linking words and references (such as 'this' or 'they') mostly used correctly?",
  ],
  [
    "Are the ideas arranged logically, with a clear progression from start to end?",
    "Is each paragraph built around one clear main idea?",
  ],
  [
    "Are the ideas sequenced so that the answer is easy to follow throughout?",
    "Are linking and reference used well, without too many or too few?",
  ],
  [
    "Is linking used so naturally that it goes almost unnoticed?",
    "Is paragraphing used skilfully throughout?",
  ],
];

const LEXICAL: Ladder = [
  [
    "Are the words used mostly suited to the task, even if basic?",
    "Can the meaning usually be understood despite errors in words?",
  ],
  [
    "Is the range of words just enough for the task, even if limited?",
    "Do errors in word choice, spelling or word form leave the meaning clear most of the time?",
  ],
  [
    "Is the range of words adequate for the task?",
    "Does the writer try less common words, even if some are not accurate?",
  ],
  [
    "Is a fair range of words used with some flexibility and precision?",
    "Are less common words and natural word partnerships used, with some awareness of style?",
  ],
  [
    "Is a wide range of words used fluently and flexibly to give exact meanings?",
    "Are less common words used skilfully, with only rare errors in choice or spelling?",
  ],
  [
    "Is a full range of words used naturally and with sophistication?",
    "Is the answer free of errors in words apart from very rare slips?",
  ],
];

const GRAMMAR: Ladder = [
  [
    "Are some sentences correct, even if most are simple?",
    "Can the meaning usually be understood despite grammar errors?",
  ],
  [
    "Are some complex sentences attempted beside the simple ones?",
    "Do grammar and punctuation errors leave the meaning clear most of the time?",
  ],
  [
    "Is there a mix of simple and complex sentences?",
    "Do grammar errors rarely make the meaning hard to follow?",
  ],
  [
    "Is a variety of complex sentences used?",
    "Are many sentences free of errors, with grammar and punctuation well controlled?",
  ],
  [
    "Is a wide range of sentence structures used?",
    "Are most sentences free of errors, with only occasional slips?",
  ],
  [
    "Is a wide range of structures used with full flexibility and accuracy?",
    "Are any errors only the rare slips a skilled writer could make?",
  ],
];

function questionsOf(prefix: string, criterion: CriterionIndex, ladder: Ladder) {
  return ladder.flatMap(([first, second], step) => {
    const level = CHECKLIST_LEVELS[step] ?? 9;
    return [
      { id: `${prefix}-${String(level)}a`, criterion, level, text: first },
      { id: `${prefix}-${String(level)}b`, criterion, level, text: second },
    ];
  });
}

const SHARED: readonly ChecklistQuestion[] = [
  ...questionsOf("cc", 1, COHERENCE),
  ...questionsOf("lr", 2, LEXICAL),
  ...questionsOf("gr", 3, GRAMMAR),
];

const CHECKLISTS: Readonly<Record<1 | 2, readonly ChecklistQuestion[]>> = {
  1: [...questionsOf("ta", 0, TASK_ACHIEVEMENT), ...SHARED],
  2: [...questionsOf("tr", 0, TASK_RESPONSE), ...SHARED],
};

/** The questions for a Task 1 or a Task 2, in the first fixed arrangement (Criterion by level). */
export function checklistFor(task: 1 | 2): readonly ChecklistQuestion[] {
  return CHECKLISTS[task];
}
