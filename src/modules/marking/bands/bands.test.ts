import type { CountedFacts } from "../facts";

import {
  capsFor,
  checklistFor,
  CHECKLIST_LEVELS,
  criterionBands,
  FLOOR_WORDS,
  floorBand,
  levelBand,
  roundBand,
  taskBand,
  writingBand,
  type ChecklistQuestion,
} from "./index";

// Ticket 31 (stories 128 and 129; spec, Writing Marking; ADR 0006): code turns the checklist
// answers and the counted facts into each Criterion's band by fixed rules; the AI never picks a
// band. Table-driven, with every edge named in the stories.

const FACTS: CountedFacts = {
  words: 280,
  minWords: 250,
  paragraphs: 5,
  sentences: 15,
  variety: 55,
  repeated: [],
  linking: { total: 8, different: 6 },
  spelling: { count: 1, words: ["goverment"] },
};

describe("the checklist: fixed yes or no questions for each Criterion, in one place", () => {
  it.each([1, 2] as const)("Task %i asks every Criterion two questions at each level", (task) => {
    const questions = checklistFor(task);
    expect(questions).toHaveLength(4 * CHECKLIST_LEVELS.length * 2);
    expect(new Set(questions.map((question) => question.id)).size).toBe(questions.length);
    for (const question of questions) expect(question.id).toMatch(/^[a-z0-9-]{1,40}$/);
  });

  it("asks about the task's own first Criterion: Task Achievement or Task Response", () => {
    expect(checklistFor(1)[0]).toMatchObject({ criterion: 0, id: "ta-4a" });
    expect(checklistFor(2)[0]).toMatchObject({ criterion: 0, id: "tr-4a" });
    expect(checklistFor(1).map((question) => question.text)).not.toEqual(
      checklistFor(2).map((question) => question.text),
    );
  });

  it("never asks for a band or a score", () => {
    for (const question of [...checklistFor(1), ...checklistFor(2)]) {
      expect(question.text).not.toMatch(/\bband\b|\bscore\b/i);
      expect(question.text.endsWith("?")).toBe(true);
    }
  });
});

const levelQuestions: readonly ChecklistQuestion[] = checklistFor(2).filter(
  (question) => question.criterion === 2,
);

/** Yes to both questions up to a level, then the given count at the next. */
function answersUpTo(full: number, next: 0 | 1 | 2): Record<string, boolean> {
  return Object.fromEntries(
    levelQuestions.map((question) => {
      const second = question.id.endsWith("b");
      const yes =
        question.level <= full ||
        (question.level === full + 1 && (next === 2 || (next === 1 && !second)));
      return [question.id, yes];
    }),
  );
}

describe("a Criterion's band from its checklist: climbing the levels", () => {
  it.each([
    [3, 0, 3],
    [3, 1, 3.5],
    [4, 0, 4],
    [5, 1, 5.5],
    [6, 0, 6],
    [6, 2, 7],
    [7, 1, 7.5],
    [8, 2, 9],
    [9, 0, 9],
  ] as const)("both yes up to level %i and %i of the next: band %d", (full, next, band) => {
    expect(levelBand(levelQuestions, answersUpTo(full, next))).toBe(band);
  });

  it("stops at the first level not met, whatever the levels above say", () => {
    const answers = { ...answersUpTo(9, 0), "lr-6a": false, "lr-6b": false };
    expect(levelBand(levelQuestions, answers)).toBe(5);
  });

  it("counts a question left unanswered as no", () => {
    expect(levelBand(levelQuestions, {})).toBe(3);
  });
});

describe("the counted facts limit a band (fixed rules from the public descriptors)", () => {
  it.each([
    [250, 250, null],
    [249, 250, 6],
    [200, 250, 6],
    [199, 250, 5],
    [150, 250, 5],
    [149, 250, 4],
    [100, 250, 4],
    [99, 250, 3],
    [140, 150, 6],
  ])("under length: %i words of %i limits the first Criterion to %s", (words, minWords, cap) => {
    const caps = capsFor(0, { ...FACTS, words, minWords }, 2);
    expect(caps.find((item) => item.reason === "under-length")?.band ?? null).toBe(cap);
  });

  it.each([
    [2, 1, 5],
    [1, 1, 6],
    [2, 2, null],
  ] as const)(
    "Task %i in %i paragraph(s) limits Coherence and Cohesion to %s",
    (task, paragraphs, cap) => {
      const caps = capsFor(1, { ...FACTS, paragraphs }, task);
      expect(caps.find((item) => item.reason === "paragraphs")?.band ?? null).toBe(cap);
    },
  );

  it("no linking words limits Coherence and Cohesion to 4", () => {
    const caps = capsFor(1, { ...FACTS, linking: { total: 0, different: 0 } }, 2);
    expect(caps).toContainEqual({ reason: "linking", band: 4 });
  });

  it.each([
    [2, 280, null],
    [12, 280, 5],
    [23, 280, 4],
    [11, 280, null],
  ])("%i spelling mistakes in %i words limits Lexical Resource to %s", (count, words, cap) => {
    const caps = capsFor(2, { ...FACTS, words, spelling: { count, words: [] } }, 2);
    expect(caps.find((item) => item.reason === "spelling")?.band ?? null).toBe(cap);
  });

  it.each([
    [30, 280, null],
    [29, 280, 5],
    [29, 90, null],
  ])("word variety of %i % in %i words limits Lexical Resource to %s", (variety, words, cap) => {
    const caps = capsFor(2, { ...FACTS, variety, words }, 2);
    expect(caps.find((item) => item.reason === "variety")?.band ?? null).toBe(cap);
  });

  it.each([
    [15, 280, null],
    [5, 280, 5],
    [6, 280, null],
  ])(
    "%i sentences in %i words limits Grammatical Range and Accuracy to %s",
    (sentences, words, cap) => {
      const caps = capsFor(3, { ...FACTS, sentences, words }, 2);
      expect(caps.find((item) => item.reason === "sentences")?.band ?? null).toBe(cap);
    },
  );
});

describe("each Criterion's band: the checklist's, then limited by the counted facts", () => {
  const allYes = Object.fromEntries(checklistFor(2).map((question) => [question.id, true]));

  it("gives 9 for every Criterion when every answer is yes and no fact limits it", () => {
    expect(criterionBands(2, allYes, FACTS).map((item) => item.band)).toEqual([9, 9, 9, 9]);
  });

  it("names each Criterion with its band, the checklist's band and what limited it", () => {
    const facts = { ...FACTS, words: 180, paragraphs: 1 };
    expect(criterionBands(2, allYes, facts)).toEqual([
      {
        criterion: "Task Response",
        band: 5,
        checklist: 9,
        caps: [{ reason: "under-length", band: 5 }],
      },
      {
        criterion: "Coherence and Cohesion",
        band: 5,
        checklist: 9,
        caps: [{ reason: "paragraphs", band: 5 }],
      },
      { criterion: "Lexical Resource", band: 9, checklist: 9, caps: [] },
      { criterion: "Grammatical Range and Accuracy", band: 9, checklist: 9, caps: [] },
    ]);
  });

  it("keeps a lower checklist band below a limit", () => {
    const answers = { ...allYes, "tr-5a": false, "tr-5b": false };
    const bands = criterionBands(2, answers, { ...FACTS, words: 180 });
    expect(bands[0]).toMatchObject({ band: 4, checklist: 4 });
  });
});

describe("an answer at or below the floor is given its band without the AI Provider", () => {
  it.each([
    [0, 0],
    [1, 1],
    [FLOOR_WORDS, 1],
  ])("%i words: band %i on every Criterion", (words, band) => {
    expect(floorBand(words)).toEqual({ band, reason: words === 0 ? "nothing" : "few-words" });
  });

  it("is not used above the floor", () => {
    expect(floorBand(FLOOR_WORDS + 1)).toBeNull();
  });
});

describe("rounding: to the nearest half band, a quarter rounding up", () => {
  it.each([
    [6, 6],
    [6.125, 6],
    [6.2, 6],
    [6.25, 6.5],
    [6.375, 6.5],
    [6.5, 6.5],
    [6.74, 6.5],
    [6.75, 7],
    [6.875, 7],
    [8.875, 9],
    [0.2, 0],
    [19 / 3, 6.5],
    [18.5 / 3, 6],
  ])("%d rounds to %d", (value, band) => {
    expect(roundBand(value)).toBe(band);
  });
});

describe("a task's band: the mean of its four Criteria, rounded", () => {
  it.each([
    [[6, 6, 6, 6], 6],
    [[6, 6, 6, 7], 6.5],
    [[6, 6.5, 6.5, 6.5], 6.5],
    [[7, 7, 7, 6.5], 7],
    [[5, 5, 5, 5.5], 5],
    [[5, 5.5, 5.5, 5.5], 5.5],
    [[9, 9, 9, 9], 9],
    [[0, 0, 0, 0], 0],
  ])("%j gives %d", (bands, band) => {
    expect(taskBand(bands)).toBe(band);
  });
});

describe("the Writing band: (Task 1 + 2 × Task 2) ÷ 3, rounded", () => {
  it.each([
    [6, 6, 6],
    [6, 7, 6.5],
    [7, 6, 6.5],
    [6, 6.5, 6.5],
    [6.5, 6, 6],
    [5, 8, 7],
    [9, 9, 9],
    [0, 0, 0],
  ])("Task 1 %d and Task 2 %d give %d", (task1, task2, band) => {
    expect(writingBand(task1, task2)).toBe(band);
  });
});
