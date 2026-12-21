import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { monthlyAllowance } from "@/modules/entitlements";
import type { Uploader } from "@/modules/files";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest, testForAdmin } from "@/modules/question-bank";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { namedMp3 } from "@tests/support/file-fixtures";

import {
  attemptInProgress,
  cancelAttempt,
  finishedAttempt,
  finishedAttempts,
  holdRecording,
  openAttempt,
  releaseRecording,
  reportRecording,
  saveAnswers,
  SOUND_CHECK_MS,
  startAttempt,
  startFacts,
  startRecording,
  submitOverdueAttempts,
} from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 25 (stories 97 to 108; ADR 0004 and 0005): a Listening Attempt. The timer starts with
 * the recording, not with the Attempt; the place in the recording only ever moves forward; the
 * checking time follows the last part; a recording that never started can cancel the Attempt
 * and give the allowance back. Through the module's interface, against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number, seconds = 0): Date =>
  new Date(NOW.getTime() + minutes * MINUTE + seconds * 1000);

const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

function choiceGroup(from: number, count: number) {
  return {
    type: "multiple_choice",
    instruction: "Choose the correct letter, A, B or C.",
    questions: Array.from({ length: count }, (_, index) => ({
      number: from + index,
      prompt: `Question ${String(from + index)} about the library?`,
      options: [
        { id: "A", text: "First option", whyNot: "SECRET-WHY-NOT" },
        { id: "B", text: "Second option" },
        { id: "C", text: "Third option" },
      ],
      answers: ["B"],
      explanation: "SECRET-EXPLANATION",
      source: "0:42",
    })),
  };
}

/**
 * A Listening Express Test: one part of an audio file, three questions; 4 minutes of recording
 * and 1 to check, so five minutes (decision 204).
 */
const LIBRARY = {
  format: 2,
  module: "listening",
  kind: "express",
  title: "Joining the library",
  listening: {
    recording: { audio: "library.mp3" },
    parts: [{ from: "0:00", to: "4:00", groups: [choiceGroup(1, 3)] }],
  },
} as const;

/**
 * A Listening Module Test: four parts of one YouTube video, 40 questions; 38 minutes of
 * recording and 2 to check, so forty minutes.
 */
const MODULE = {
  ...LIBRARY,
  kind: "module",
  title: "Listening in full",
  listening: {
    recording: { youtube: "abcdefghijk" },
    parts: [
      { from: "0:00", to: "9:30", groups: [choiceGroup(1, 10)] },
      { from: "9:30", to: "19:00", groups: [choiceGroup(11, 10)] },
      { from: "19:00", to: "28:30", groups: [choiceGroup(21, 10)] },
      { from: "28:30", to: "38:00", groups: [choiceGroup(31, 10)] },
    ],
  },
} as const;

async function addUser(role: "student" | "admin", id: string = randomUUID()): Promise<string> {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Someone', ${`${randomUUID()}@example.com`}, ${role}, true, now(), now())`,
  );
  return id;
}

async function published(json: unknown, audio: readonly string[]): Promise<string> {
  const folder = `t-${randomUUID()}`;
  const files = [
    { name: `${folder}/test.json`, bytes: new TextEncoder().encode(JSON.stringify(json)) },
    ...audio.map((name) => ({ name: `${folder}/${name}`, bytes: namedMp3(folder) })),
  ];
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(files),
    sourceName: `${folder}.zip`,
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return testId;
}

const library = (): Promise<string> => published(LIBRARY, ["library.mp3"]);

/** The Student on Plus, with a Listening Module Mock started. */
async function moduleOnPlus(studentId: string): Promise<string> {
  const testId = await published(MODULE, []);
  await recordPremiumPeriod(database().db, {
    studentId,
    tierRank: 1,
    startsAt: at(-60),
    endsAt: at(60 * 24 * 30),
    createdBy: ADMIN_ID,
  });
  return started(studentId, testId);
}

async function started(studentId: string, testId: string, when = NOW): Promise<string> {
  const result = await startAttempt(database().db, { studentId, testId, at: when });
  if (!result.ok) throw new Error(`not started: ${result.reason}`);
  return result.attemptId;
}

async function expressLeft(studentId: string): Promise<number | undefined> {
  const allowance = await monthlyAllowance(database().db, studentId, NOW);
  return allowance.kinds.find((line) => line.kind === "express")?.left;
}

const open = (studentId: string, attemptId: string, when: Date) =>
  openAttempt(database().db, { studentId, attemptId, at: when }, store.storage);

const report = (
  studentId: string,
  attemptId: string,
  place: { part: number; seconds: number; ended?: boolean },
  when: Date,
) =>
  reportRecording(database().db, {
    studentId,
    attemptId,
    part: place.part,
    seconds: place.seconds,
    ended: place.ended ?? false,
    at: when,
  });

let student: string;

beforeAll(async () => {
  await addUser("admin", ADMIN_ID);
});

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses cascade`);
  student = await addUser("student");
});

describe("the start page of a Listening Test", () => {
  it("says how many parts it has, with no passage title", async () => {
    const testId = await library();
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts).toMatchObject({
      module: "listening",
      kind: "express",
      minutes: 5,
      passages: 1,
      questions: 3,
      passageTitle: null,
      parts: [{ type: "multiple_choice", questions: 3 }],
      decision: { ok: true },
    });
  });
});

describe("the start page's count of questions (decision 248)", () => {
  it("counts a question that picks two as two, the same in every line: 2 marks", async () => {
    const [two] = choiceGroup(1, 1).questions;
    const testId = await published(
      {
        ...LIBRARY,
        title: "Two things the library lends",
        listening: {
          recording: { audio: "library.mp3" },
          parts: [
            {
              from: "0:00",
              to: "4:00",
              groups: [
                {
                  ...choiceGroup(1, 1),
                  choose: 2,
                  instruction: "Choose TWO letters, A to D.",
                  questions: [
                    {
                      ...two,
                      options: [...(two?.options ?? []), { id: "D", text: "Fourth option" }],
                      answers: ["B", "C"],
                    },
                  ],
                },
                choiceGroup(3, 2),
              ],
            },
          ],
        },
      },
      ["library.mp3"],
    );
    const facts = await startFacts(database().db, { studentId: student, testId, at: NOW });
    expect(facts).toMatchObject({
      questions: 4,
      parts: [
        { type: "multiple_choice", questions: 2 },
        { type: "multiple_choice", questions: 2 },
      ],
    });
  });
});

describe("before the recording starts (stories 97 and 98)", () => {
  it("uses the allowance but holds the timer until the recording starts", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    expect(await expressLeft(student)).toBe(7);
    const opened = await open(student, attemptId, at(2));
    expect(opened).toMatchObject({
      state: "running",
      module: "listening",
      minutes: 4.5,
      deadline: new Date(NOW.getTime() + SOUND_CHECK_MS),
      recording: { started: false, place: null, ended: false },
    });
  });

  it("sends each part's stretch of the one recording, and no answers (decision 204)", async () => {
    const opened = await open(student, await moduleOnPlus(student), at(1));
    if (opened?.state !== "running" || opened.sheet.module !== "listening")
      throw new Error("not a running Listening Attempt");
    const { sheet } = opened;
    expect(sheet.checkSeconds).toBe(30);
    expect(sheet.parts.map((part) => part.recording)).toEqual([
      { kind: "youtube", videoId: "abcdefghijk", from: 0, to: 570 },
      { kind: "youtube", videoId: "abcdefghijk", from: 570, to: 1140 },
      { kind: "youtube", videoId: "abcdefghijk", from: 1140, to: 1710 },
      { kind: "youtube", videoId: "abcdefghijk", from: 1710, to: 2280 },
    ]);
    expect(sheet.parts.flatMap((part) => part.groups)).toHaveLength(4);
    for (const secret of ["SECRET-EXPLANATION", "SECRET-WHY-NOT", '"source"', "0:42"])
      expect(JSON.stringify(opened)).not.toContain(secret);
    expect(JSON.stringify(sheet)).not.toContain('"answers"');
  });

  it("sends an audio file's part by a short-lived address, with its stretch", async () => {
    const opened = await open(student, await started(student, await library()), at(1));
    if (opened?.state !== "running" || opened.sheet.module !== "listening")
      throw new Error("not a running Listening Attempt");
    expect(opened.sheet.checkSeconds).toBe(30);
    const [only] = opened.sheet.parts;
    expect(only?.recording).toMatchObject({ kind: "audio", from: 0, to: 240 });
    expect(only?.recording.kind === "audio" ? only.recording.url : null).toMatch(
      /^https:\/\/store\.test\/read\/.+type=audio%2Fmpeg/,
    );
  });

  it("is submitted by the clock if the recording is never started in time", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    const late = new Date(NOW.getTime() + SOUND_CHECK_MS + MINUTE);
    expect(await submitOverdueAttempts(database().db, late)).toHaveLength(1);
    expect(await open(student, attemptId, late)).toEqual({ state: "submitted", attemptId });
  });
});

describe("starting the recording (story 98)", () => {
  it("starts the timer: the deadline is the part and its 30 seconds from now (decision 215)", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    const result = await startRecording(database().db, {
      studentId: student,
      attemptId,
      at: at(3),
    });
    expect(result).toEqual({ ok: true, deadline: at(7, 30), now: at(3) });
    expect(await open(student, attemptId, at(4))).toMatchObject({
      deadline: at(7, 30),
      // A minute on, the recording is a minute in: it never stops (decision 209).
      recording: { started: true, place: { part: 0, seconds: 60 }, ended: false },
    });
    expect((await attemptInProgress(database().db, student, at(4)))?.deadline).toEqual(at(7, 30));
  });

  it("starts once: pressing again, or from a reloaded page, keeps the first start", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: at(3) });
    const again = await startRecording(database().db, {
      studentId: student,
      attemptId,
      at: at(4),
    });
    expect(again).toEqual({ ok: true, deadline: at(7, 30), now: at(4) });
  });

  it("is refused for another Student's Attempt, a Reading Attempt and one already closed", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    const other = await addUser("student");
    const startOf = (studentId: string, id: string, when: Date) =>
      startRecording(database().db, { studentId, attemptId: id, at: when });
    expect(await startOf(other, attemptId, at(1))).toEqual({ ok: false, reason: "not_found" });
    expect(await startOf(student, randomUUID(), at(1))).toEqual({
      ok: false,
      reason: "not_found",
    });
    const late = new Date(NOW.getTime() + SOUND_CHECK_MS + MINUTE);
    expect(await startOf(student, attemptId, late)).toEqual({ ok: false, reason: "closed" });
  });

  it("counts the Result's time from the recording's start", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: at(3) });
    const overdue = await submitOverdueAttempts(database().db, at(9));
    expect(overdue).toHaveLength(1);
    const done = await finishedAttempt(database().db, { studentId: student, attemptId });
    expect(done).toMatchObject({ state: "submitted", startedAt: at(3), submittedAt: at(7, 30) });
  });
});

describe("the place in the recording (story 103)", () => {
  async function playing(): Promise<string> {
    const attemptId = await moduleOnPlus(student);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    return attemptId;
  }

  it("is kept as reported, and a reloaded page carries on from where the recording is by the clock", async () => {
    const attemptId = await playing();
    const result = await report(student, attemptId, { part: 0, seconds: 42.5 }, at(1));
    expect(result).toEqual({
      ok: true,
      place: { part: 0, seconds: 42.5 },
      deadline: at(40),
      now: at(1),
    });
    expect(await open(student, attemptId, at(1, 10))).toMatchObject({
      recording: { started: true, place: { part: 0, seconds: 70 }, ended: false },
    });
  });

  it("is not paused by leaving: a page opened later is on the timetable, each part then its 30 seconds (decisions 209 and 215)", async () => {
    const attemptId = await playing();
    await report(student, attemptId, { part: 0, seconds: 30 }, at(0, 30));
    // Part 1 lasts 9:30; at 9:45 its checking time is half gone.
    expect(await open(student, attemptId, at(9, 45))).toMatchObject({
      recording: { started: true, place: { part: 0, seconds: 585 }, ended: false },
    });
    // At 10:00 Part 2 starts; at 10:30 it is 30 seconds in.
    expect(await open(student, attemptId, at(10, 30))).toMatchObject({
      recording: { started: true, place: { part: 1, seconds: 30 }, ended: false },
    });
    expect(await open(student, attemptId, at(39))).toMatchObject({
      recording: { started: true, place: { part: 3, seconds: 540 }, ended: false },
    });
    // The last part has ended: its checking time is running.
    expect(await open(student, attemptId, at(39, 45))).toMatchObject({
      recording: { started: true, place: { part: 3, seconds: 585 }, ended: true },
    });
  });

  it("never goes back: an earlier place, or an earlier part, keeps the furthest", async () => {
    const attemptId = await playing();
    await report(student, attemptId, { part: 1, seconds: 10 }, at(6));
    for (const earlier of [
      { part: 1, seconds: 4 },
      { part: 0, seconds: 300 },
    ]) {
      const result = await report(student, attemptId, earlier, at(6, 5));
      expect(result).toMatchObject({ ok: true, place: { part: 1, seconds: 10 } });
    }
  });

  it("never runs ahead of the time since the recording started", async () => {
    const attemptId = await playing();
    const result = await report(student, attemptId, { part: 0, seconds: 500 }, at(1));
    expect(result).toMatchObject({ ok: true, place: { part: 0, seconds: 60 } });
  });

  it("is refused before the recording starts, for an unknown part and for anyone else", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    expect(await report(student, attemptId, { part: 0, seconds: 1 }, at(1))).toEqual({
      ok: false,
      reason: "not_started",
    });
    await startRecording(database().db, { studentId: student, attemptId, at: at(1) });
    expect(await report(student, attemptId, { part: 1, seconds: 1 }, at(2))).toEqual({
      ok: false,
      reason: "unknown_part",
    });
    const other = await addUser("student");
    expect(await report(other, attemptId, { part: 0, seconds: 1 }, at(2))).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("is refused once the Attempt is closed", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    expect(await report(student, attemptId, { part: 0, seconds: 1 }, at(6))).toEqual({
      ok: false,
      reason: "closed",
    });
  });
});

// Decision 246: a part the browser would not start waits at its start for the Student's press;
// the server's clock waits with it, for a minute at most, once for each part.
describe("a held part (decision 246)", () => {
  async function playing(): Promise<string> {
    const attemptId = await moduleOnPlus(student);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    return attemptId;
  }
  const hold = (attemptId: string, part: number, when: Date, studentId = student) =>
    holdRecording(database().db, { studentId, attemptId, part, at: when });
  const release = (attemptId: string, when: Date) =>
    releaseRecording(database().db, { studentId: student, attemptId, at: when });

  it("waits with the page: the part starts at the press, and the deadline moves on by the wait", async () => {
    const attemptId = await playing();
    // Part 2 starts at 10:00 by the clock; the page says it is held 3 seconds later.
    expect(await hold(attemptId, 1, at(10, 3))).toEqual({
      ok: true,
      deadline: at(41),
      now: at(10, 3),
    });
    expect(await release(attemptId, at(10, 23))).toEqual({
      ok: true,
      deadline: at(40, 23),
      now: at(10, 23),
    });
    expect(await open(student, attemptId, at(10, 33))).toMatchObject({
      deadline: at(40, 23),
      recording: { started: true, place: { part: 1, seconds: 10 }, ended: false },
    });
  });

  it("waits a minute at most, also when the page was closed while it waited", async () => {
    const attemptId = await playing();
    await hold(attemptId, 1, at(10));
    expect(await open(student, attemptId, at(10, 40))).toMatchObject({
      recording: { place: { part: 1, seconds: 0 } },
    });
    expect(await open(student, attemptId, at(12))).toMatchObject({
      recording: { place: { part: 1, seconds: 60 } },
    });
    expect(await release(attemptId, at(12))).toMatchObject({ ok: true, deadline: at(41) });
  });

  it("is refused for a part not at its start by the clock, and twice for the same part", async () => {
    const attemptId = await playing();
    expect(await hold(attemptId, 2, at(10, 3))).toEqual({ ok: false, reason: "not_due" });
    expect(await hold(attemptId, 1, at(11))).toEqual({ ok: false, reason: "not_due" });
    expect(await hold(attemptId, 1, at(10, 3))).toMatchObject({ ok: true });
    expect(await hold(attemptId, 1, at(10, 10))).toEqual({ ok: false, reason: "not_due" });
    await release(attemptId, at(10, 13));
    expect(await hold(attemptId, 1, at(10, 15))).toEqual({ ok: false, reason: "not_due" });
    expect(await hold(attemptId, 9, at(10, 15))).toEqual({ ok: false, reason: "unknown_part" });
  });

  it("is refused before the recording starts and for anyone else's", async () => {
    const attemptId = await moduleOnPlus(student);
    expect(await hold(attemptId, 0, NOW)).toEqual({ ok: false, reason: "not_started" });
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    const other = await addUser("student");
    expect(await hold(attemptId, 1, at(10), other)).toEqual({ ok: false, reason: "not_found" });
  });

  it("changes nothing when nothing is held", async () => {
    const attemptId = await playing();
    expect(await release(attemptId, at(5))).toEqual({ ok: true, deadline: at(40), now: at(5) });
  });
});

describe("the checking time (story 104)", () => {
  it("starts when the last part ends: the deadline comes forward to the checking time", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    const result = await report(student, attemptId, { part: 0, seconds: 90, ended: true }, at(2));
    expect(result).toMatchObject({ ok: true, deadline: at(2, 30) });
    expect(await open(student, attemptId, at(2, 10))).toMatchObject({
      deadline: at(2, 30),
      // Ten seconds of the 30 are gone: the page opened again shows 20 left.
      recording: { ended: true, place: { part: 0, seconds: 250 } },
    });
    const again = await report(
      student,
      attemptId,
      { part: 0, seconds: 90, ended: true },
      at(2, 20),
    );
    expect(again).toMatchObject({ ok: true, deadline: at(2, 30) });
  });

  it("never gives more time than the timer has left", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    const result = await report(
      student,
      attemptId,
      { part: 0, seconds: 240, ended: true },
      at(4, 15),
    );
    expect(result).toMatchObject({ ok: true, deadline: at(4, 30) });
  });

  it("does not end the recording from an earlier part", async () => {
    const attemptId = await moduleOnPlus(student);
    await startRecording(database().db, { studentId: student, attemptId, at: NOW });
    const result = await report(student, attemptId, { part: 0, seconds: 60, ended: true }, at(2));
    expect(result).toMatchObject({ ok: true, deadline: at(40) });
  });
});

describe("a recording that cannot be played (story 108)", () => {
  it("cancels the Attempt before the recording starts: the allowance and the Test count return", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await saveAnswers(database().db, {
      studentId: student,
      attemptId,
      answers: [{ number: 1, value: "A" }],
      at: at(1),
    });
    expect(await expressLeft(student)).toBe(7);
    const result = await cancelAttempt(database().db, {
      studentId: student,
      attemptId,
      at: at(1),
    });
    expect(result).toEqual({ ok: true });
    expect(await expressLeft(student)).toBe(8);
    expect((await testForAdmin(database().db, testId))?.timesTaken).toBe(0);
    expect(await open(student, attemptId, at(1))).toBeNull();
    expect(await attemptInProgress(database().db, student, at(1))).toBeNull();
    expect(await finishedAttempts(database().db, student)).toEqual([]);
    expect(await started(student, testId, at(2))).toEqual(expect.any(String));
  });

  it("is refused once the recording has started, and for anyone else's", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    const other = await addUser("student");
    const cancel = (studentId: string) =>
      cancelAttempt(database().db, { studentId, attemptId, at: at(1) });
    expect(await cancel(other)).toEqual({ ok: false, reason: "not_found" });
    await startRecording(database().db, { studentId: student, attemptId, at: at(1) });
    expect(await cancel(student)).toEqual({ ok: false, reason: "started" });
    expect(await expressLeft(student)).toBe(7);
  });

  it("is cancelled for a lost connection while the recording plays, and the allowance comes back (decision 224)", async () => {
    const testId = await library();
    const attemptId = await started(student, testId);
    await startRecording(database().db, { studentId: student, attemptId, at: at(1) });
    expect(await expressLeft(student)).toBe(7);
    const result = await cancelAttempt(database().db, {
      studentId: student,
      attemptId,
      lost: true,
      at: at(2),
    });
    expect(result).toEqual({ ok: true });
    expect(await expressLeft(student)).toBe(8);
    expect(await finishedAttempts(database().db, student)).toEqual([]);
  });
});
