import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { monthlyAllowance } from "@/modules/entitlements";
import { markAnswers } from "@/modules/objective-marking";
import type { Uploader } from "@/modules/files";
import { recordPremiumPeriod } from "@/modules/premium";
import {
  hideTest,
  importTests,
  publishTest,
  saveTestContent,
  testForAdmin,
} from "@/modules/question-bank";
import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { memoryLogger } from "@tests/support/memory-logger";

import {
  attemptAbout,
  attemptInProgress,
  finishedAttempt,
  OVERDUE_ATTEMPTS_CRON,
  openAttempt,
  overdueAttemptsJob,
  saveAnswers,
  startAttempt,
  startFacts,
  submitAttempt,
  submitOverdueAttempts,
} from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 19 (stories 70 to 82 and 85; ADR 0004): starting an Attempt, the clock held by the
 * server, saving answers, submitting by the Student and by the clock. Through the module's
 * interface, against a real PostgreSQL, with the clock injected.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number, seconds = 0): Date =>
  new Date(NOW.getTime() + minutes * MINUTE + seconds * 1000);

/** A Reading Express Test of three Multiple Choice questions, five minutes long. */
const MARKETS = {
  format: 2,
  module: "reading",
  kind: "express",
  title: "Night markets",
  minutes: 5,
  reading: {
    passages: [
      {
        title: "After dark",
        paragraphs: [
          { letter: "A", text: "Night markets open after dark in many towns." },
          { letter: "B", text: "Most stalls sell food, and some sell clothes." },
        ],
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [1, 2, 3].map((number) => ({
              number,
              prompt: `Question ${String(number)} about the markets?`,
              options: [
                { id: "A", text: "Secret option text", whyNot: "SECRET-WHY-NOT" },
                { id: "B", text: "Another option" },
                { id: "C", text: "A third option" },
              ],
              answers: ["B"],
              explanation: "SECRET-EXPLANATION",
              source: "B",
            })),
          },
        ],
      },
    ],
  },
} as const;

/** A Reading Express Test of gap questions (ticket 21): two sentences and a summary. */
const STREETS = {
  ...MARKETS,
  title: "Streets",
  reading: {
    passages: [
      {
        title: "Streets for people",
        paragraphs: [{ letter: "A", text: "Trams once ran down the middle of every street." }],
        groups: [
          {
            type: "sentence_completion",
            wordLimit: 2,
            instruction: "Complete the sentences. Choose NO MORE THAN TWO WORDS from the passage.",
            questions: [
              {
                number: 1,
                prompt: "Trams ran down the ____.",
                answers: ["(the) SECRETMIDDLE"],
                explanation: "SECRET-EXPLANATION",
                source: "A",
              },
              { number: 2, prompt: "They served every ____.", answers: ["SECRETSTREET"] },
            ],
          },
          {
            type: "summary_completion",
            wordLimit: 1,
            instruction: "Complete the summary. Choose ONE WORD ONLY from the passage.",
            text: "Growing {3} networks moved cyclists aside.",
            questions: [{ number: 3, answers: ["SECRETTRAM"] }],
          },
        ],
      },
    ],
  },
} as const;

/** A Reading Express Test of Matching Headings (ticket 22): two paragraphs, four headings. */
const BICYCLE = {
  ...MARKETS,
  title: "The bicycle",
  reading: {
    passages: [
      {
        title: "The bicycle",
        paragraphs: [
          { letter: "A", text: "At first the bicycle was a toy for the wealthy." },
          { letter: "B", text: "Cyclists asked councils for smooth roads." },
        ],
        groups: [
          {
            type: "matching_headings",
            instruction: "Choose the correct heading for each paragraph.",
            headings: [
              { id: "i", text: "A short period of success" },
              { id: "ii", text: "Roads improved for a new kind of traveller" },
              { id: "iii", text: "From luxury to everyday transport" },
              { id: "iv", text: "Homes move further from work" },
            ],
            questions: [
              {
                number: 1,
                prompt: "Paragraph A",
                answers: ["iii"],
                source: "A",
                explanation: "SECRET-EXPLANATION",
              },
              { number: 2, prompt: "Paragraph B", answers: ["ii"], source: "B" },
            ],
          },
        ],
      },
    ],
  },
} as const;

const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

async function addUser(role: "student" | "admin", id: string = randomUUID()): Promise<string> {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${randomUUID()}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

async function importJson(name: string, json: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const report = await importTests(database().db, fakeStorage().storage, {
    admin,
    zip: zipFiles([{ name: `${name}/test.json`, bytes }]),
    sourceName: `${name}.zip`,
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

async function published(json: unknown = MARKETS): Promise<string> {
  const testId = await importJson(`t-${randomUUID()}`, json);
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

/** A Reading Module Test: three passages, 40 Multiple Choice questions, 60 minutes. */
function readingModule(): unknown {
  const [passage] = MARKETS.reading.passages;
  const [group] = passage.groups;
  const [question] = group.questions;
  const passageOf = (from: number, count: number) => ({
    ...passage,
    groups: [
      {
        ...group,
        questions: Array.from({ length: count }, (_, index) => ({
          ...question,
          number: from + index,
        })),
      },
    ],
  });
  return {
    ...MARKETS,
    kind: "module",
    title: "Markets in full",
    minutes: 60,
    reading: { passages: [passageOf(1, 13), passageOf(14, 13), passageOf(27, 14)] },
  };
}

async function started(studentId: string, testId: string, when = NOW): Promise<string> {
  const result = await startAttempt(database().db, { studentId, testId, at: when });
  if (!result.ok) throw new Error(`not started: ${result.reason}`);
  return result.attemptId;
}

async function expressLeft(studentId: string, when = NOW): Promise<number | undefined> {
  const allowance = await monthlyAllowance(database().db, studentId, when);
  return allowance.kinds.find((line) => line.kind === "express")?.left;
}

type Database = ReturnType<typeof database>["db"];

/** Each question right or wrong after submitting, worked out from the finished Attempt. */
async function attemptReview(db: Database, input: { studentId: string; attemptId: string }) {
  const done = await finishedAttempt(db, input);
  if (done?.state !== "submitted") return done;
  const questions = markAnswers(done.test, done.answers);
  return {
    state: done.state,
    attemptId: done.attemptId,
    title: done.test.title,
    module: done.module,
    kind: done.kind,
    submittedAt: done.submittedAt,
    submittedBy: done.submittedBy,
    right: questions.filter((question) => question.right).length,
    total: questions.length,
    questions,
  };
}

let student: string;
let startingTiers: Awaited<ReturnType<typeof readSetting<"tiers">>>;

beforeAll(async () => {
  await addUser("admin", ADMIN_ID);
  startingTiers = await readSetting(database().db, "tiers");
});

afterEach(async () => {
  const tiers = await readSetting(database().db, "tiers");
  if (JSON.stringify(tiers) !== JSON.stringify(startingTiers))
    await changeSetting(database().db, {
      key: "tiers",
      value: startingTiers,
      admin: { id: ADMIN_ID, name: "Admin" },
    });
});

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses cascade`);
  student = await addUser("student");
});

describe("the start page (story 70)", () => {
  it("says what the Test holds, its length and the allowance left, without using any", async () => {
    const testId = await published();
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts).toMatchObject({
      testId,
      title: "Night markets",
      module: "reading",
      kind: "express",
      minutes: 5,
      passages: 1,
      questions: 3,
      passageTitle: "After dark",
      parts: [{ type: "multiple_choice", questions: 3 }],
      decision: { ok: true, left: 8 },
      inProgress: null,
    });
    expect(await expressLeft(student)).toBe(8);
    expect((await testForAdmin(database().db, testId))?.timesTaken).toBe(0);
  });

  it("says why a Basic Student cannot start a Module Mock", async () => {
    const testId = await published(readingModule());
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts?.decision).toEqual({ ok: false, reason: "not-on-tier", comesWith: "Plus" });
  });

  it("is nothing for a Draft, a Hidden or an unknown Test", async () => {
    const draft = await importJson("draft", MARKETS);
    const hidden = await published();
    await hideTest(database().db, { adminId: ADMIN_ID, testId: hidden, at: NOW });
    for (const testId of [draft, hidden, randomUUID(), "nonsense"])
      expect(await startFacts(database().db, { studentId: student, testId, at: NOW })).toBeNull();
  });

  it("names the Attempt already in progress", async () => {
    const first = await published();
    const attemptId = await started(student, first);
    const other = await published();
    const facts = await startFacts(database().db, { studentId: student, testId: other, at: NOW });
    expect(facts?.inProgress).toEqual({
      attemptId,
      title: "Night markets",
      module: "reading",
      deadline: at(5),
    });
  });
});

describe("starting an Attempt (stories 71, 72 and 80)", () => {
  it("records the start, the length and the deadline, counts the allowance and the Test", async () => {
    const testId = await published();
    const attemptId = await started(student, testId);
    expect(await expressLeft(student)).toBe(7);
    expect((await testForAdmin(database().db, testId))?.timesTaken).toBe(1);
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: at(1) });
    expect(open).toMatchObject({
      state: "running",
      title: "Night markets",
      deadline: at(5),
      now: at(1),
      answers: {},
    });
  });

  it("copies the entitlement, with the Trial mark, into the Attempt", async () => {
    const testId = await published(readingModule());
    await recordPremiumPeriod(database().db, {
      studentId: student,
      tierRank: 2,
      startsAt: at(-60),
      endsAt: at(60 * 24 * 30),
      createdBy: ADMIN_ID,
    });
    const attemptId = await started(student, testId);
    const { rows } = await database().db.execute<{ entitlement: unknown }>(
      sql`select entitlement from attempts where id = ${attemptId}`,
    );
    expect(rows[0]?.entitlement).toEqual({
      kind: "module",
      tierRank: 2,
      trial: false,
      result: { bandScore: true, explanations: true, writingMarking: "detailed" },
    });
  });

  it("refuses a second Attempt while one is in progress, naming it, and uses nothing", async () => {
    const attemptId = await started(student, await published());
    const other = await published();
    const result = await startAttempt(database().db, {
      studentId: student,
      testId: other,
      at: NOW,
    });
    expect(result).toEqual({ ok: false, reason: "in_progress", attemptId });
    expect(await expressLeft(student)).toBe(7);
    expect((await testForAdmin(database().db, other))?.timesTaken).toBe(0);
  });

  it("starts only one of two starts at the same moment", async () => {
    const testId = await published();
    const results = await Promise.all(
      [1, 2].map(() => startAttempt(database().db, { studentId: student, testId, at: NOW })),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await expressLeft(student)).toBe(7);
  });

  it("refuses what the Tier does not include, and none left, recording nothing", async () => {
    const moduleTest = await published(readingModule());
    expect(
      await startAttempt(database().db, { studentId: student, testId: moduleTest, at: NOW }),
    ).toEqual({ ok: false, reason: "not-on-tier", comesWith: "Plus" });
    const tiers = await readSetting(database().db, "tiers");
    await changeSetting(database().db, {
      key: "tiers",
      value: tiers.map((tier, rank) =>
        rank === 0 ? { ...tier, allowance: { ...tier.allowance, express: 1 } } : tier,
      ),
      admin: { id: ADMIN_ID, name: "Admin" },
    });
    const express = await published();
    await submitAttempt(database().db, {
      studentId: student,
      attemptId: await started(student, express),
      at: at(1),
    });
    const refused = await startAttempt(database().db, {
      studentId: student,
      testId: express,
      at: at(2),
    });
    expect(refused).toMatchObject({ ok: false, reason: "none-left", offerPremium: true });
    expect((await testForAdmin(database().db, express))?.timesTaken).toBe(1);
  });

  it("refuses a Draft, a Hidden Test and an unknown one as not found", async () => {
    const draft = await importJson("draft", MARKETS);
    const hidden = await published();
    await hideTest(database().db, { adminId: ADMIN_ID, testId: hidden, at: NOW });
    for (const testId of [draft, hidden, randomUUID()])
      expect(await startAttempt(database().db, { studentId: student, testId, at: NOW })).toEqual({
        ok: false,
        reason: "not_found",
      });
    expect(await expressLeft(student)).toBe(8);
  });

  it("starts after the Attempt in progress ran out, submitting it by the clock first", async () => {
    const first = await started(student, await published());
    const second = await started(student, await published(), at(6));
    expect(await attemptInProgress(database().db, student, at(6))).toMatchObject({
      attemptId: second,
    });
    expect(
      await attemptReview(database().db, { studentId: student, attemptId: first }),
    ).toMatchObject({ state: "submitted", submittedBy: "clock", submittedAt: at(5) });
  });
});

describe("the band table copied at the start (ticket 23, story 138)", () => {
  async function onTier(rank: 1 | 2): Promise<void> {
    await recordPremiumPeriod(database().db, {
      studentId: student,
      tierRank: rank,
      startsAt: at(-60),
      endsAt: at(60 * 24 * 30),
      createdBy: ADMIN_ID,
    });
  }

  async function finished(attemptId: string) {
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(1) });
    const done = await finishedAttempt(database().db, { studentId: student, attemptId });
    if (done?.state !== "submitted") throw new Error("not submitted");
    return done;
  }

  it("keeps the Reading band table with a Module Mock whose entitlement has the Band Score", async () => {
    await onTier(1);
    const attemptId = await started(student, await published(readingModule()));
    const tables = await readSetting(database().db, "bandTables");
    const done = await finished(attemptId);
    expect(done.bandTable).toEqual(tables.reading);
    expect(done).toMatchObject({
      kind: "module",
      module: "reading",
      startedAt: NOW,
      submittedAt: at(1),
      copy: { kind: "module", tierRank: 1, trial: false, result: { bandScore: true } },
    });
  });

  it("keeps none with an Express Mock, or a Tier whose Result has no Band Score", async () => {
    await onTier(1);
    expect((await finished(await started(student, await published()))).bandTable).toBeNull();
    const tiers = structuredClone(startingTiers);
    tiers[1].result = { bandScore: false, explanations: false, writingMarking: "none" };
    await changeSetting(database().db, {
      key: "tiers",
      value: tiers,
      admin: { id: ADMIN_ID, name: "Admin" },
    });
    const attemptId = await started(student, await published(readingModule()), at(2));
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(3) });
    const done = await finishedAttempt(database().db, { studentId: student, attemptId });
    expect(done).toMatchObject({ state: "submitted", bandTable: null });
  });
});

describe("what the browser receives (story 85)", () => {
  it("has the passage and questions, and never an answer, explanation, reason or source", async () => {
    const attemptId = await started(student, await published());
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: NOW });
    if (open?.state !== "running" || open.sheet.module !== "reading")
      throw new Error("not a running Reading Attempt");
    const sent = JSON.stringify(open);
    expect(sent).toContain("Night markets open after dark");
    expect(sent).toContain("Secret option text");
    for (const hidden of ["SECRET-WHY-NOT", "SECRET-EXPLANATION", '"source"', '"explanation"'])
      expect(sent).not.toContain(hidden);
    expect(JSON.stringify(open.sheet)).not.toContain('"answers"');
    expect(open.sheet.passages[0]?.groups[0]?.questions[0]).toEqual({
      number: 1,
      prompt: "Question 1 about the markets?",
      options: [
        { id: "A", text: "Secret option text" },
        { id: "B", text: "Another option" },
        { id: "C", text: "A third option" },
      ],
      paragraph: null,
      numbers: [1],
    });
  });
});

describe("gap questions (ticket 21, stories 92, 93, 125 and 126)", () => {
  it("sends the sentences, the summary and the word limits, and never an accepted answer", async () => {
    const attemptId = await started(student, await published(STREETS));
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: NOW });
    if (open?.state !== "running" || open.sheet.module !== "reading")
      throw new Error("not a running Reading Attempt");
    const sent = JSON.stringify(open);
    for (const hidden of ["SECRET", '"source"', '"explanation"'])
      expect(sent).not.toContain(hidden);
    expect(JSON.stringify(open.sheet)).not.toContain('"answers"');
    expect(open.sheet.passages[0]?.groups).toMatchObject([
      {
        type: "sentence_completion",
        wordLimit: 2,
        questions: [{ number: 1, prompt: "Trams ran down the ____." }, { number: 2 }],
      },
      {
        type: "summary_completion",
        wordLimit: 1,
        text: "Growing {3} networks moved cyclists aside.",
        questions: [{ number: 3, prompt: null, options: null }],
      },
    ]);
  });

  it("marks each gap after submitting, keeping the word limit's reason", async () => {
    const attemptId = await started(student, await published(STREETS));
    await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: [
        { number: 1, value: "  The secretmiddle. " },
        { number: 2, value: "every secretstreet here" },
        { number: 3, value: "secret tram" },
      ],
      at: at(1),
    });
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(2) });
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toMatchObject({
      right: 1,
      total: 3,
      questions: [
        { number: 1, answer: "  The secretmiddle. ", right: true, reason: null },
        {
          number: 2,
          answer: "every secretstreet here",
          right: false,
          reason: { kind: "word_limit", limit: 2 },
        },
        { number: 3, right: false, reason: { kind: "word_limit", limit: 1 } },
      ],
    });
  });
});

describe("Matching Headings (ticket 22, story 94)", () => {
  it("sends the headings and each question's paragraph, and never an answer", async () => {
    const attemptId = await started(student, await published(BICYCLE));
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: NOW });
    if (open?.state !== "running" || open.sheet.module !== "reading")
      throw new Error("not a running Reading Attempt");
    const sent = JSON.stringify(open);
    for (const hidden of ["SECRET", '"source"', '"explanation"'])
      expect(sent).not.toContain(hidden);
    expect(JSON.stringify(open.sheet)).not.toContain('"answers"');
    expect(open.sheet.passages[0]?.groups[0]).toMatchObject({
      type: "matching_headings",
      headings: [
        { id: "i", text: "A short period of success" },
        { id: "ii", text: "Roads improved for a new kind of traveller" },
        { id: "iii", text: "From luxury to everyday transport" },
        { id: "iv", text: "Homes move further from work" },
      ],
      questions: [
        { number: 1, prompt: "Paragraph A", options: null, paragraph: "A" },
        { number: 2, prompt: "Paragraph B", options: null, paragraph: "B" },
      ],
    });
  });

  it("keeps a heading moved to another paragraph, and marks each paragraph", async () => {
    const attemptId = await started(student, await published(BICYCLE));
    const save = (answers: readonly { number: number; value: string }[], minute: number) =>
      saveAnswers(database().db, { studentId: student, attemptId, answers, at: at(minute) });
    await save([{ number: 1, value: "ii" }], 1);
    await save(
      [
        { number: 1, value: "" },
        { number: 2, value: "ii" },
      ],
      2,
    );
    await save([{ number: 1, value: "iii" }], 3);
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(4) });
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toMatchObject({
      right: 2,
      total: 2,
      questions: [
        { number: 1, answer: "iii", right: true },
        { number: 2, answer: "ii", right: true },
      ],
    });
  });
});

describe("the clock (stories 72, 73 and 76; ADR 0004)", () => {
  it("gives the deadline and the server's time with each page and each save", async () => {
    const attemptId = await started(student, await published());
    const save = await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: [{ number: 1, value: "B" }],
      at: at(2, 30),
    });
    expect(save).toEqual({ ok: true, deadline: at(5), now: at(2, 30) });
  });

  it("opens the same Attempt with its answers and the time really left, from any device", async () => {
    const attemptId = await started(student, await published());
    await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: [
        { number: 1, value: "B" },
        { number: 3, value: "A" },
      ],
      at: at(1),
    });
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: at(4) });
    expect(open).toMatchObject({ state: "running", answers: { 1: "B", 3: "A" }, now: at(4) });
    expect(await attemptInProgress(database().db, student, at(4))).toEqual({
      attemptId,
      title: "Night markets",
      module: "reading",
      deadline: at(5),
    });
  });

  it("is submitted by the clock when opened after its time ran out", async () => {
    const attemptId = await started(student, await published());
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: at(9) });
    expect(open).toEqual({ state: "submitted", attemptId });
    expect(await attemptInProgress(database().db, student, at(9))).toBeNull();
  });
});

describe("saving answers (stories 74 and 75)", () => {
  async function save(attemptId: string, when: Date, answers = [{ number: 2, value: "C" }]) {
    return saveAnswers(database().db, { studentId: student, attemptId, answers, at: when });
  }

  it("keeps the newest answer to each question, and clears an emptied one", async () => {
    const attemptId = await started(student, await published());
    await save(attemptId, at(1), [
      { number: 1, value: "A" },
      { number: 2, value: "B" },
    ]);
    await save(attemptId, at(2), [
      { number: 1, value: "C" },
      { number: 2, value: "" },
    ]);
    const open = await openAttempt(database().db, { studentId: student, attemptId, at: at(3) });
    expect(open?.state === "running" ? open.answers : null).toEqual({ 1: "C" });
  });

  it("accepts a save up to 30 seconds after the deadline, not after", async () => {
    const attemptId = await started(student, await published());
    expect(await save(attemptId, at(5, 30))).toMatchObject({ ok: true });
    expect(await save(attemptId, at(5, 31))).toEqual({ ok: false, reason: "closed" });
  });

  it("refuses a save to a submitted Attempt", async () => {
    const attemptId = await started(student, await published());
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(1) });
    expect(await save(attemptId, at(2))).toEqual({ ok: false, reason: "closed" });
  });

  it("answers not found for another Student's Attempt and an unknown one", async () => {
    const attemptId = await started(student, await published());
    const other = await addUser("student");
    expect(
      await saveAnswers(database().db, {
        studentId: other,
        attemptId,
        answers: [{ number: 1, value: "A" }],
        at: at(1),
      }),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await save(randomUUID(), at(1))).toEqual({ ok: false, reason: "not_found" });
    expect(await openAttempt(database().db, { studentId: other, attemptId, at: at(1) })).toBeNull();
  });

  it("refuses a question the Test does not have, saving nothing of the save", async () => {
    const attemptId = await started(student, await published());
    expect(
      await save(attemptId, at(1), [
        { number: 1, value: "A" },
        { number: 41, value: "A" },
      ]),
    ).toEqual({ ok: false, reason: "unknown_question" });
    expect(
      await openAttempt(database().db, { studentId: student, attemptId, at: at(1) }),
    ).toMatchObject({ answers: {} });
  });

  it("keeps working after the Test is hidden or changed (story 227)", async () => {
    const testId = await published();
    const attemptId = await started(student, testId);
    await hideTest(database().db, { adminId: ADMIN_ID, testId, at: at(1) });
    await saveTestContent(database().db, {
      adminId: ADMIN_ID,
      testId,
      at: at(1),
      content: { ...MARKETS, title: "Changed" },
    });
    expect(await save(attemptId, at(2))).toMatchObject({ ok: true });
    expect(
      await openAttempt(database().db, { studentId: student, attemptId, at: at(2) }),
    ).toMatchObject({ title: "Night markets" });
    expect(
      await submitAttempt(database().db, { studentId: student, attemptId, at: at(3) }),
    ).toEqual({ ok: true, attemptId });
  });
});

describe("submitting (stories 77 to 79)", () => {
  it("submits once: a second submit changes nothing", async () => {
    const attemptId = await started(student, await published());
    await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: [
        { number: 1, value: "B" },
        { number: 2, value: "A" },
      ],
      at: at(1),
    });
    expect(
      await submitAttempt(database().db, { studentId: student, attemptId, at: at(2) }),
    ).toEqual({ ok: true, attemptId });
    expect(
      await submitAttempt(database().db, { studentId: student, attemptId, at: at(3) }),
    ).toEqual({ ok: true, attemptId });
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toEqual({
      state: "submitted",
      attemptId,
      title: "Night markets",
      module: "reading",
      kind: "express",
      submittedAt: at(2),
      submittedBy: "student",
      right: 1,
      total: 3,
      questions: [
        { number: 1, answer: "B", right: true, reason: null },
        { number: 2, answer: "A", right: false, reason: null },
        { number: 3, answer: null, right: false, reason: null },
      ],
    });
    expect(await attemptInProgress(database().db, student, at(3))).toBeNull();
  });

  it("counts a submit at or after zero as the clock's, at the deadline", async () => {
    const attemptId = await started(student, await published());
    await submitAttempt(database().db, { studentId: student, attemptId, at: at(5, 10) });
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toMatchObject({
      submittedBy: "clock",
      submittedAt: at(5),
    });
  });

  it("answers not found for another Student's Attempt", async () => {
    const attemptId = await started(student, await published());
    const other = await addUser("student");
    expect(await submitAttempt(database().db, { studentId: other, attemptId, at: at(1) })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await attemptReview(database().db, { studentId: other, attemptId })).toBeNull();
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toEqual({
      state: "running",
      attemptId,
    });
  });
});

describe("the sweep of Attempts past their deadline (story 78; ADR 0008)", () => {
  it("runs every minute", () => {
    expect(OVERDUE_ATTEMPTS_CRON).toBe("* * * * *");
  });

  it("submits by the clock every Attempt past its deadline and its grace, and no other", async () => {
    const early = await started(student, await published(), at(0));
    const otherStudent = await addUser("student");
    const late = await started(otherStudent, await published(), at(3));
    expect(await submitOverdueAttempts(database().db, at(5, 20))).toEqual([]);
    expect(await submitOverdueAttempts(database().db, at(5, 31))).toEqual([
      { attemptId: early, studentId: student },
    ]);
    expect(
      await attemptReview(database().db, { studentId: student, attemptId: early }),
    ).toMatchObject({
      submittedBy: "clock",
      submittedAt: at(5),
    });
    expect(
      await attemptReview(database().db, { studentId: otherStudent, attemptId: late }),
    ).toEqual({ state: "running", attemptId: late });
    expect(await submitOverdueAttempts(database().db, at(5, 31))).toEqual([]);
  });

  it("is a job that moves the clock forward, safe to run twice", async () => {
    const attemptId = await started(student, await published());
    const memory = memoryLogger();
    const job = overdueAttemptsJob({ db: database().db, now: () => at(10) });
    const envelope = { correlationId: "5a0c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d", data: {} };
    await job.handle(envelope, memory.logger);
    await job.handle(envelope, memory.logger);
    expect(await attemptReview(database().db, { studentId: student, attemptId })).toMatchObject({
      state: "submitted",
      submittedBy: "clock",
    });
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ message: "overdue attempts submitted", submitted: 1 }),
    );
    expect(JSON.stringify(memory.lines())).not.toContain(student);
  });

  it("hands on the Attempts it submitted, once, for their Marking (ticket 31)", async () => {
    const attemptId = await started(student, await published());
    const handed: unknown[] = [];
    const afterSubmit = (submitted: unknown, correlationId: string): Promise<void> => {
      handed.push({ submitted, correlationId });
      return Promise.resolve();
    };
    const job = overdueAttemptsJob({ db: database().db, now: () => at(10), afterSubmit });
    const envelope = { correlationId: "5a0c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d", data: {} };
    await job.handle(envelope, memoryLogger().logger);
    await job.handle(envelope, memoryLogger().logger);
    expect(handed).toEqual([
      {
        submitted: [{ attemptId, studentId: student }],
        correlationId: envelope.correlationId,
      },
    ]);
  });
});

describe("what a support ticket may name (ticket 41, story 167)", () => {
  it("answers the Test, its version, title and question count for the Student's own Attempt", async () => {
    const testId = await published();
    const attemptId = await started(student, testId);
    const about = await attemptAbout(database().db, { studentId: student, attemptId });
    expect(about).toMatchObject({ testId, title: "Night markets", questions: 3 });
    expect(about?.versionId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("answers nothing for another Student's Attempt, an unknown one or an id that is not one", async () => {
    const attemptId = await started(student, await published());
    const other = await addUser("student");
    for (const input of [
      { studentId: other, attemptId },
      { studentId: student, attemptId: randomUUID() },
      { studentId: student, attemptId: "nonsense" },
    ])
      expect(await attemptAbout(database().db, input)).toBeNull();
  });
});
