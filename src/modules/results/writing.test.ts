import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { testFileSchema } from "@/lib/test-format";
import { zipFiles } from "@/lib/zip";
import { saveAnswers, startAttempt, submitAttempt } from "@/modules/attempts";
import { askForMarking } from "@/modules/marking";
import type { Uploader } from "@/modules/files";
import { recordPremiumPeriod } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { changeSetting, readSetting } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import { attemptResult, takenTests } from "./index";

/**
 * Ticket 27 (stories 120 and 127): a Writing Result shows what the Student wrote beside the Model
 * Answer uploaded with the Test, on every Tier. An Express Mock shows only this, the same on every
 * Tier, with nothing locked and no Band Score. The Model Answer is shown only once the Attempt is
 * submitted. Marking comes with ticket 31. Against a real PostgreSQL.
 */

const database = freshTestDatabase();
const store = fakeStorage();
const NOW = new Date("2026-12-10T06:00:00Z");
const MINUTE = 60 * 1000;
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * MINUTE);
const ADMIN_ID = randomUUID();
const admin: Uploader = { userId: ADMIN_ID, role: "admin" };

type Example = { readonly testId: string; readonly modelAnswers: readonly string[] };

type Folder = ReturnType<typeof formatFolders>[number];

function exampleFolder(name: string): Folder {
  const folder = formatFolders("examples").find((item) => item.name === name);
  if (folder === undefined) throw new Error(`no example ${name}`);
  return folder;
}

function modelAnswersOf(folder: Folder): readonly string[] {
  const test = testFileSchema.parse(
    JSON.parse(new TextDecoder().decode(folder.files["test.json"])),
  );
  if (test.module !== "writing") throw new Error("not a Writing example");
  return test.writing.tasks.map((task) => task.modelAnswer);
}

async function published(name: string): Promise<Example> {
  const folder = exampleFolder(name);
  const prefix = `t-${randomUUID()}`;
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(
      Object.entries(folder.files).map(([file, bytes]) => ({ name: `${prefix}/${file}`, bytes })),
    ),
    sourceName: "writing.zip",
    checkVideo: playingVideos,
    at: NOW,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  const result = await publishTest(database().db, { adminId: ADMIN_ID, testId, at: NOW });
  if (!result.ok) throw new Error("not published");
  return { testId, modelAnswers: modelAnswersOf(folder) };
}

async function addStudent(tierRank: 1 | 2 | null): Promise<string> {
  const id = randomUUID();
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${id}, 'Asha', ${`${id}@example.com`}, 'student', true, now(), now())`,
  );
  if (tierRank !== null)
    await recordPremiumPeriod(database().db, {
      studentId: id,
      tierRank,
      startsAt: at(-60),
      endsAt: at(60 * 24 * 30),
      createdBy: ADMIN_ID,
    });
  return id;
}

async function taken(studentId: string, testId: string, texts: readonly string[]) {
  const started = await startAttempt(database().db, { studentId, testId, at: NOW });
  if (!started.ok) throw new Error(`not started: ${started.reason}`);
  const { attemptId } = started;
  const answers = texts.map((value, index) => ({ number: index + 1, value }));
  if (answers.length > 0)
    await saveAnswers(database().db, { studentId, attemptId, answers, at: at(1) });
  return attemptId;
}

const submit = (studentId: string, attemptId: string, minutes: number) =>
  submitAttempt(database().db, { studentId, attemptId, at: at(minutes) });

beforeAll(async () => {
  await database().db.execute(
    sql`INSERT INTO users (id, name, email, role, active, created_at, updated_at)
        VALUES (${ADMIN_ID}, 'Admin', ${`${ADMIN_ID}@example.com`}, 'admin', true, now(), now())`,
  );
});

beforeEach(async () => {
  await database().db.execute(sql`truncate attempts, allowance_uses, markings cascade`);
});

describe("a Writing Module Mock's Result", () => {
  it("shows each task's text, the Student's answer with its words, and the Model Answer", async () => {
    const { testId, modelAnswers } = await published("writing-module-academic-writing-1");
    const student = await addStudent(1);
    const attemptId = await taken(student, testId, ["The chart shows growth.", ""]);
    await submit(student, attemptId, 55);
    const result = await attemptResult(database().db, { studentId: student, attemptId });
    expect(result).toMatchObject({
      state: "submitted",
      module: "writing",
      kind: "module",
      title: "Academic Writing 1",
      submittedBy: "student",
      secondsTaken: 55 * 60,
    });
    if (result?.state !== "submitted" || result.module !== "writing") throw new Error("no Result");
    expect(result.tasks).toEqual([
      expect.objectContaining({
        number: 1,
        name: "Task 1",
        minWords: 150,
        answer: "The chart shows growth.",
        words: 4,
        modelAnswer: modelAnswers[0],
      }),
      expect.objectContaining({ number: 2, name: "Task 2", answer: "", words: 0 }),
    ]);
    expect(result.tasks[1]?.modelAnswer).toBe(modelAnswers[1]);
    expect(result.tasks[0]?.text).toMatch(/^The chart shows the percentage/);
  });

  it("is the same on Plus and on Max", async () => {
    const { testId } = await published("writing-module-academic-writing-1");
    const shown = await Promise.all(
      ([1, 2] as const).map(async (rank) => {
        const student = await addStudent(rank);
        const attemptId = await taken(student, testId, ["Same words."]);
        await submit(student, attemptId, 30);
        const result = await attemptResult(database().db, { studentId: student, attemptId });
        return result?.state === "submitted" && result.module === "writing" ? result.tasks : null;
      }),
    );
    expect(shown[0]).toEqual(shown[1]);
  });
});

describe("a Writing Module Mock's Marking on its Result (ticket 31)", () => {
  async function resultOn(rank: 1 | 2) {
    const { testId } = await published("writing-module-academic-writing-1");
    const studentId = await addStudent(rank);
    const attemptId = await taken(studentId, testId, ["The chart shows growth."]);
    await submit(studentId, attemptId, 30);
    await askForMarking(database().db, { studentId, attemptId }, at(30));
    const result = await attemptResult(database().db, { studentId, attemptId, at: at(31) });
    if (result?.state !== "submitted" || result.module !== "writing") throw new Error("none");
    return result;
  }

  it("shows the Marking being prepared on Plus, with what went wrong locked", async () => {
    const result = await resultOn(1);
    expect(result.marking).toEqual({ state: "preparing" });
    expect(result.locked).toEqual({ marking: false, detailed: true });
  });

  it("locks nothing on Max", async () => {
    expect((await resultOn(2)).locked).toEqual({ marking: false, detailed: false });
  });

  it("locks the Marking when the copy did not include it (by the Setting), with no Marking", async () => {
    const tiers = await readSetting(database().db, "tiers");
    const plusWithout = { ...tiers[1], result: { ...tiers[1].result, writingMarking: "none" } };
    const admin = { id: ADMIN_ID, name: "Admin" };
    await changeSetting(database().db, {
      key: "tiers",
      value: [tiers[0], plusWithout, tiers[2]],
      admin,
    });
    try {
      const result = await resultOn(1);
      expect(result.marking).toBeNull();
      expect(result.locked).toEqual({ marking: true, detailed: true });
    } finally {
      await changeSetting(database().db, { key: "tiers", value: tiers, admin });
    }
  });
});

describe("a Writing Express Mock's Result (story 120)", () => {
  it("shows the text and the Model Answer, the same on Basic and Max, with no band", async () => {
    const { testId, modelAnswers } = await published("writing-express-two-rivers");
    const results = await Promise.all(
      ([null, 2] as const).map(async (rank) => {
        const student = await addStudent(rank);
        const attemptId = await taken(student, testId, ["Two rivers, two stories."]);
        await submit(student, attemptId, 8);
        return attemptResult(database().db, { studentId: student, attemptId });
      }),
    );
    for (const result of results) {
      if (result?.state !== "submitted" || result.module !== "writing")
        throw new Error("no Result");
      expect(result.kind).toBe("express");
      expect(result.tasks).toEqual([
        expect.objectContaining({
          name: null,
          minWords: 50,
          words: 4,
          modelAnswer: modelAnswers[0],
        }),
      ]);
      expect(result.marking).toBeNull();
      expect(result.locked).toEqual({ marking: false, detailed: false });
      expect(JSON.stringify(result)).not.toMatch(/band|explanation/i);
    }
  });
});

describe("before and after", () => {
  it("shows no Model Answer while the Attempt runs", async () => {
    const { testId } = await published("writing-express-two-rivers");
    const student = await addStudent(null);
    const attemptId = await taken(student, testId, ["Still writing"]);
    expect(await attemptResult(database().db, { studentId: student, attemptId })).toEqual({
      state: "running",
      attemptId,
    });
  });

  it("is not found for another Student", async () => {
    const { testId } = await published("writing-express-two-rivers");
    const student = await addStudent(null);
    const attemptId = await taken(student, testId, ["Mine"]);
    await submit(student, attemptId, 5);
    const other = await addStudent(null);
    expect(await attemptResult(database().db, { studentId: other, attemptId })).toBeNull();
  });

  it("counts the Test as Taken, with no score", async () => {
    const { testId } = await published("writing-express-two-rivers");
    const student = await addStudent(null);
    const attemptId = await taken(student, testId, ["Mine"]);
    await submit(student, attemptId, 5);
    const all = await takenTests(database().db, student);
    expect(all.get(testId)).toEqual({ times: 1, last: null, best: null });
  });
});
