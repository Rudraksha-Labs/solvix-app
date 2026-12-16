import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import {
  addAnswer,
  addGroup,
  addSection,
  changePartTimes,
  changeQuestionFields,
  changeRecording,
  changeTop,
  KIND_CHOICE_PROBLEM,
  type Work,
} from "@/lib/test-form";
import { freshTestDatabase } from "@tests/support/database";

import {
  chooseListeningKind,
  createTest,
  listTests,
  publishTest,
  saveTestWork,
  testForAdmin,
  testWorkFor,
} from "./index";

/**
 * Ticket 04 (decision 204; spec stories 22 to 30): a Listening Test made in the form starts with
 * its Test Kind open. At the end the Admin chooses one Module Mock, or Express Mocks, one for each
 * part, named "Title (Part 1)"… as an import names them. Through the module's interface, against a
 * real PostgreSQL.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-12T06:00:00Z");
let adminId: string;

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, admin_actions, users cascade`);
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, active, created_at, updated_at)
        VALUES ('An Admin', ${`${randomUUID()}@example.com`}, 'admin', true, now(), now())
        RETURNING id`,
  );
  adminId = rows[0]?.id ?? "";
});

const db = () => database().db;

const NO_FIELDS = { prompt: "", options: [], answers: [], explanation: "", source: "", whyNot: {} };

/** A part of one sentence to complete, at these times. */
function withPart(work: Work, section: number, times: { from: string; to: string }): Work {
  const at = { section, group: 0, question: 0 };
  let next = addGroup(work, section, "sentence_completion");
  next = changeQuestionFields(next, at, {
    prompt: `In part ${String(section + 1)} it opens at ____.`,
  });
  next = addAnswer(next, at, "nine", NO_FIELDS).work;
  return changePartTimes(next, section, times);
}

/** The work of a new Listening Test with two parts of one video, ready to choose. */
async function openTest(): Promise<{ testId: string; work: Work }> {
  const testId = await createTest(db(), { adminId, module: "listening", kind: "express", at: NOW });
  const opened = await testWorkFor(db(), testId);
  if (opened?.work === null || opened === null) throw new Error("not made");
  let work: Work = changeTop(opened.work, { title: "Around town" });
  work = changeRecording(work, { youtube: "abcdefghijk" });
  work = withPart(work, 0, { from: "0:00", to: "6:30" });
  work = withPart(addSection(work), 1, { from: "6:30", to: "13:00" });
  const saved = await saveTestWork(db(), { adminId, testId, work, at: NOW });
  if (!saved.ok) throw new Error(`not saved: ${saved.reason}`);
  return { testId, work };
}

describe("a Listening Test made in the form", () => {
  it("starts with its Test Kind open, and cannot be published until it is chosen", async () => {
    const { testId } = await openTest();
    expect((await testWorkFor(db(), testId))?.problems).toContain(KIND_CHOICE_PROBLEM);
    const result = await publishTest(db(), { adminId, testId, at: NOW });
    expect("problems" in result ? result.problems : []).toContain(KIND_CHOICE_PROBLEM);
  });

  it("cannot close the choice by saving work without it", async () => {
    const { testId, work } = await openTest();
    if (work.module !== "listening") throw new Error("not Listening");
    const { kindOpen, ...closed } = work;
    expect(kindOpen).toBe(true);
    expect(await saveTestWork(db(), { adminId, testId, work: closed, at: NOW })).toEqual({
      ok: false,
      reason: "locked",
    });
  });
});

describe("choosing at the end", () => {
  it("One Module Mock keeps the Test, now a Module Mock with every part", async () => {
    const { testId } = await openTest();
    expect(await chooseListeningKind(db(), { adminId, testId, kind: "module", at: NOW })).toEqual({
      ok: true,
      testIds: [testId],
    });
    const opened = await testWorkFor(db(), testId);
    expect(opened).toMatchObject({
      kind: "module",
      work: { kind: "module", title: "Around town" },
    });
    expect(opened?.work).not.toHaveProperty("kindOpen");
    expect(opened?.problems).not.toContain(KIND_CHOICE_PROBLEM);
  });

  it("Express Mocks makes one Draft for each part, Title (Part 1) and (Part 2), each keeping its numbers (decision 210)", async () => {
    const { testId } = await openTest();
    const chosen = await chooseListeningKind(db(), { adminId, testId, kind: "express", at: NOW });
    if (!chosen.ok) throw new Error(JSON.stringify(chosen));
    expect(chosen.testIds[0]).toBe(testId);
    const rows = await listTests(db(), { module: "listening" });
    expect(rows.map((row) => [row.title, row.kind, row.state]).sort()).toEqual([
      ["Around town (Part 1)", "express", "draft"],
      ["Around town (Part 2)", "express", "draft"],
    ]);
    const second = await testForAdmin(db(), chosen.testIds[1] ?? "");
    const parts = second?.content.module === "listening" ? second.content.listening.parts : [];
    expect(parts).toEqual([expect.objectContaining({ from: "6:30", to: "13:00" })]);
    expect(parts[0]?.groups[0]?.questions[0]?.number).toBeGreaterThan(1);
    expect((await testWorkFor(db(), chosen.testIds[1] ?? ""))?.work).toMatchObject({
      kind: "express",
      title: "Around town (Part 2)",
    });
  });

  it("refuses until every part is whole, saying what is missing", async () => {
    const testId = await createTest(db(), {
      adminId,
      module: "listening",
      kind: "module",
      at: NOW,
    });
    const chosen = await chooseListeningKind(db(), { adminId, testId, kind: "express", at: NOW });
    expect(chosen).toMatchObject({ ok: false, reason: "unfinished" });
    expect("problems" in chosen ? chosen.problems : []).toContain("The title is missing or empty");
  });

  it("is made once: a Test whose Test Kind is chosen, or not made in the form, is refused", async () => {
    const { testId } = await openTest();
    await chooseListeningKind(db(), { adminId, testId, kind: "module", at: NOW });
    expect(await chooseListeningKind(db(), { adminId, testId, kind: "express", at: NOW })).toEqual({
      ok: false,
      reason: "not_open",
    });
    const unknown = { adminId, testId: randomUUID(), kind: "module" as const, at: NOW };
    expect(await chooseListeningKind(db(), unknown)).toEqual({ ok: false, reason: "not_found" });
  });

  it("is recorded", async () => {
    const { testId } = await openTest();
    await chooseListeningKind(db(), { adminId, testId, kind: "express", at: NOW });
    const { rows } = await db().execute<{ what: string }>(
      sql`SELECT what FROM admin_actions ORDER BY what`,
    );
    expect(rows.map((row) => row.what)).toContain("made 2 Express Mocks from its parts");
  });
});
