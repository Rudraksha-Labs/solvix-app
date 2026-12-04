import {
  AGREE_WITHIN,
  apartCriteria,
  ARRANGEMENTS,
  arrangedChecklist,
  checklistFor,
  givenBands,
  markingsAgree,
  OUT_OF_LINE_FROM,
  outOfLine,
} from "./index";

// Ticket 32 (spec, Writing Marking; decisions 101 and 112): every answer is marked twice in two
// fixed arrangements of the same checklist; when they agree within half a band on every
// Criterion each band is the lower of the two, otherwise a third marking decides by the middle of
// three; a Writing band 1.5 bands or more from the Student's Reading and Listening is out of line.
// The thresholds and arrangements are fixed in one place; these tables test them at their edges.

describe("the three fixed arrangements of the checklist", () => {
  const ids = (task: 1 | 2, ordinal: 1 | 2 | 3) =>
    arrangedChecklist(task, ordinal).map((question) => question.id);

  it("are named in one place, one for each marking", () => {
    expect(ARRANGEMENTS).toEqual(["as-written", "criterion-reversed", "level-by-level"]);
  });

  it("asks the first marking the checklist as written", () => {
    expect(ids(2, 1)).toEqual(checklistFor(2).map((question) => question.id));
  });

  it("asks the second one Criterion at a time, its questions in reverse order", () => {
    const second = ids(2, 2);
    expect(second.slice(0, 13)).toEqual([
      ...["tr-9b", "tr-9a", "tr-8b", "tr-8a", "tr-7b", "tr-7a"],
      ...["tr-6b", "tr-6a", "tr-5b", "tr-5a", "tr-4b", "tr-4a", "cc-9b"],
    ]);
    expect(second.at(-1)).toBe("gr-4a");
  });

  it("asks the third level by level across the four Criteria", () => {
    expect(ids(1, 3).slice(0, 9)).toEqual([
      ...["ta-4a", "ta-4b", "cc-4a", "cc-4b", "lr-4a", "lr-4b", "gr-4a", "gr-4b"],
      "ta-5a",
    ]);
  });

  it("asks the same questions in each, each once, and the three orders differ", () => {
    for (const task of [1, 2] as const) {
      const first = ids(task, 1);
      const orders = [first, ids(task, 2), ids(task, 3)];
      for (const order of orders) expect([...order].sort()).toEqual([...first].sort());
      expect(new Set(orders.map((order) => order.join())).size).toBe(3);
    }
  });

  it("gives the same arrangement every time", () => {
    expect(ids(2, 3)).toEqual(ids(2, 3));
  });
});

describe("whether two markings agree", () => {
  it("allows half a band, fixed in one place", () => {
    expect(AGREE_WITHIN).toBe(0.5);
  });

  it.each([
    ["the same on every Criterion", [6, 6, 6, 6], [6, 6, 6, 6], true],
    ["exactly half a band apart", [6, 6.5, 5.5, 6], [6.5, 6, 6, 5.5], true],
    ["one Criterion a whole band apart", [6, 6, 5.5, 6], [6, 6, 6.5, 6], false],
    ["one Criterion a band and a half apart", [7.5, 6, 6, 6], [6, 6, 6, 6], false],
    ["at the floor and the ceiling", [0, 9, 0, 9], [0.5, 8.5, 0.5, 8.5], true],
  ])("%s: %s and %s agree is %s", (_name, first, second, agree) => {
    expect(markingsAgree(first, second)).toBe(agree);
  });

  it("names the Criteria more than half a band apart, with every marking's band", () => {
    const names = ["A", "B", "C", "D"];
    const runs = [
      [6.5, 6.5, 5.5, 6],
      [6.5, 6.5, 6.5, 6],
      [6.5, 6.5, 6, 6],
    ];
    expect(apartCriteria(names, runs)).toEqual([{ criterion: "C", bands: [5.5, 6.5, 6] }]);
    expect(apartCriteria(names, runs.slice(0, 1))).toEqual([]);
  });
});

describe("the band given for each Criterion", () => {
  it.each([
    [
      "two that agree: the lower of the two",
      [
        [6, 6.5, 5.5, 7],
        [6.5, 6, 6, 7],
      ],
      [6, 6, 5.5, 7],
    ],
    [
      "three: the middle",
      [
        [6.5, 6.5, 5.5, 6],
        [6.5, 6.5, 6.5, 6],
        [6.5, 6.5, 6, 6],
      ],
      [6.5, 6.5, 6, 6],
    ],
    [
      "three, all different: the middle",
      [
        [4, 9, 5, 6],
        [6, 7, 7, 5],
        [5, 8, 6, 4],
      ],
      [5, 8, 6, 5],
    ],
    ["one marking alone: its own", [[5, 5, 5, 5]], [5, 5, 5, 5]],
  ])("%s", (_name, runs, given) => {
    expect(givenBands(runs)).toEqual(given);
  });
});

describe("whether a Writing band is out of line with the Student's other bands", () => {
  it("is 1.5 bands or more, fixed in one place", () => {
    expect(OUT_OF_LINE_FROM).toBe(1.5);
  });

  it.each([
    ["exactly 1.5 below the average", 5, { reading: 7, listening: 6 }, true],
    ["exactly 1.5 above the average", 8, { reading: 7, listening: 6 }, true],
    ["just under 1.5 from the average", 5.5, { reading: 7, listening: 6.5 }, false],
    ["Reading only: against Reading", 5, { reading: 6.5, listening: null }, true],
    ["Listening only: against Listening", 6, { reading: null, listening: 7 }, false],
    ["neither: no check", 1, { reading: null, listening: null }, false],
  ])("%s", (_name, writing, others, far) => {
    expect(outOfLine(writing, others)).toBe(far);
  });
});
