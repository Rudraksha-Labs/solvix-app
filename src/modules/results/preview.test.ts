import { sql } from "drizzle-orm";

import { testFileSchema, type TestFile } from "@/lib/test-format";
import { changeSetting, STARTING_SETTINGS } from "@/modules/settings";
import { freshTestDatabase } from "@tests/support/database";
import { formatFolders } from "@tests/support/format-checker";

import { PREVIEW_ATTEMPT, previewResult, type ReadingResult, type WritingResult } from "./index";

/**
 * Ticket 29 (story 225): an Admin's preview shows the Result a Max Student would see for the
 * answers given, built from the Test itself: no Attempt is made or kept. Against a real
 * PostgreSQL (the band table is a Setting).
 */

const database = freshTestDatabase();
const START = new Date("2026-12-04T06:00:00Z");
const END = new Date("2026-12-04T06:12:30Z");
const ADMIN = { id: "8d3c1f9e-1b2a-4c3d-9e8f-7a6b5c4d3e2f", name: "Admin" };

function example(name: string): TestFile {
  const folder = formatFolders("examples").find((item) => item.name === name);
  const json = folder?.files["test.json"];
  if (json === undefined) throw new Error(`no example ${name}`);
  return testFileSchema.parse(JSON.parse(new TextDecoder().decode(json)));
}

async function preview(test: TestFile, answers: Readonly<Record<number, string>>) {
  return previewResult(database().db, {
    testId: "0f9e8d7c-6b5a-4c3d-8e1f-2a3b4c5d6e7f",
    test,
    answers,
    startedAt: START,
    submittedAt: END,
  });
}

function reading(result: ReadingResult | WritingResult | null): ReadingResult {
  if (result === null || result.module === "writing") throw new Error("not a reading result");
  return result;
}

beforeEach(async () => {
  await database().db.execute(sql`truncate settings, setting_changes cascade`);
});

describe("previewing a Test (story 225)", () => {
  it("shows a Module Mock as Max: the estimated Band Score, by Question Type and every explanation", async () => {
    const test = example("reading-module-academic-reading-1");
    const result = reading(await preview(test, { 1: "iii", 2: "nonsense" }));
    expect(result).toMatchObject({
      attemptId: PREVIEW_ATTEMPT,
      title: test.title,
      kind: "module",
      explanations: true,
      locked: { band: false, byType: false, explanations: false },
      secondsTaken: 750,
    });
    expect(result.band).not.toBeNull();
    expect(result.byType?.length).toBeGreaterThan(0);
    expect(result.questions.every((question) => question.explanation !== null)).toBe(true);
    expect(result.questions[1]).toMatchObject({ answer: "nonsense", right: false });
  });

  it("shows an Express Mock as every Student sees one: right and wrong, no Band Score", async () => {
    const result = reading(
      await preview(example("reading-express-rooftop-gardens"), { 2: "TRUE" }),
    );
    expect(result).toMatchObject({ band: null, byType: null, explanations: false });
    expect(result.questions[1]).toMatchObject({ answer: "True", explanation: null });
  });

  it("reads the band table as it is now", async () => {
    const test = example("reading-module-academic-reading-1");
    const oneRight = { 1: "iii" };
    expect(reading(await preview(test, oneRight))).toMatchObject({ band: 1, score: { right: 1 } });
    const generous = { ...STARTING_SETTINGS.bandTables, reading: [{ from: 1, band: 9 }] };
    expect(
      await changeSetting(database().db, { key: "bandTables", value: generous, admin: ADMIN }),
    ).toMatchObject({ ok: true });
    expect(reading(await preview(test, oneRight)).band).toBe(9);
  });

  it("shows what the highest Tier includes by the Settings now", async () => {
    const tiers = structuredClone(STARTING_SETTINGS.tiers);
    tiers[2].result.explanations = false;
    const changed = await changeSetting(database().db, {
      key: "tiers",
      value: tiers,
      admin: ADMIN,
    });
    expect(changed).toMatchObject({ ok: true });
    const result = reading(await preview(example("reading-module-academic-reading-1"), {}));
    expect(result).toMatchObject({ explanations: false, locked: { explanations: true } });
    expect(result.band).not.toBeNull();
  });

  it("shows a Writing Test's answers beside its Model Answers", async () => {
    const test = example("writing-module-academic-writing-1");
    const result = await preview(test, { 1: "The chart shows growth.", 2: "" });
    if (result?.module !== "writing") throw new Error("not writing");
    expect(result.tasks.map((task) => [task.name, task.words])).toEqual([
      ["Task 1", 4],
      ["Task 2", 0],
    ]);
    expect(result.tasks[0]?.modelAnswer.length).toBeGreaterThan(0);
  });

  it("makes and keeps no Attempt", async () => {
    await preview(example("reading-express-rooftop-gardens"), { 1: "TRUE" });
    const { rows } = await database().db.execute<{ n: number }>(
      sql`select count(*)::int as n from attempts`,
    );
    expect(rows[0]?.n).toBe(0);
  });
});
