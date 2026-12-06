import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { startQueue, type Queue } from "@/lib/jobs";
import { studentGoal } from "@/modules/accounts";
import { finishedAttempts } from "@/modules/attempts";
import { listConsultancies, waitingLinks } from "@/modules/consultancies";
import { MARK_WRITING } from "@/modules/marking";
import { tierAt } from "@/modules/premium";
import { publishedTests } from "@/modules/question-bank";
import { readSetting } from "@/modules/settings";
import { adminTickets } from "@/modules/support";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { runChecker } from "@tests/support/format-checker";
import { memoryLogger } from "@tests/support/memory-logger";
import { playingVideos } from "@tests/support/videos";

import { demoTestsJson } from "../../../scripts/demo-tests.mjs";
import { settingsStep } from "../settings-step";

import { runSeed, studentOf, type SeedDeps, type SeedReport } from "./index";

// Ticket 45: the seed command produces a believable demo, through the modules' own interfaces,
// against a real database: an Admin, Students on Basic, Plus, Max and a Trial, a waiting
// Consultancy Link, a Consultancy, Tests of each Module and kind, a Test taken twice, a Writing
// Marking queued (the worker flags it), and support tickets Open, In progress and Resolved. A
// second run keeps the demo as it is.

const database = freshTestDatabase();
const ROOT = path.resolve(import.meta.dirname, "../../..");
const DEMO_TESTS = path.join(ROOT, "docs/demo-tests");
const NOW = new Date("2026-12-15T06:00:00Z");
const LOGINS = {
  admin: { name: "Demo Admin", email: "demo.admin@solvix.local", password: "demo-admin-password" },
  studentPassword: "demo-student-password",
};

let queue: Queue;
let report: SeedReport;

function deps(): SeedDeps {
  return {
    db: database().db,
    storage: fakeStorage().storage,
    logger: memoryLogger().logger,
    checkVideo: playingVideos,
    sealingKey: Buffer.alloc(32, 7),
    secret: "a-session-secret-of-at-least-thirty-two-characters",
    appUrl: "http://localhost:3000",
    queue: () => Promise.resolve(queue),
    now: () => NOW,
  };
}

beforeAll(async () => {
  queue = await startQueue({ databaseUrl: database().url, logger: memoryLogger().logger });
  await settingsStep({ db: database().db, logger: memoryLogger().logger });
  report = await runSeed(deps(), LOGINS);
}, 120_000);

afterAll(async () => {
  await queue.stop({ graceful: false, wait: true });
});

const student = (key: Parameters<typeof studentOf>[1]) => studentOf(report.people, key);

describe("the demo seed (ticket 45)", () => {
  it("seeds once, and a second run keeps the demo as it is", async () => {
    expect(report.outcome).toBe("seeded");
    const again = await runSeed(deps(), LOGINS);
    expect(again.outcome).toBe("already-seeded");
    expect(again.people).toEqual(report.people);
  });

  it("has Students on Basic, Plus and Max, and one on the Trial from an approved link", async () => {
    const db = database().db;
    expect((await tierAt(db, student("basic"), NOW)).rank).toBe(0);
    expect((await tierAt(db, student("plus"), NOW)).rank).toBe(1);
    expect((await tierAt(db, student("max"), NOW)).rank).toBe(2);
    const trial = await tierAt(db, student("trial"), NOW);
    expect(trial).toMatchObject({ trial: true });
    expect(trial.rank).toBe((await readSetting(db, "trial")).tierRank);
  });

  it("gives every demo Student a Goal", async () => {
    for (const id of report.people.students.values())
      expect((await studentGoal(database().db, id))?.targetBand).toBeGreaterThanOrEqual(6);
  });

  it("has a Consultancy and a Consultancy Link waiting for an Admin", async () => {
    const db = database().db;
    expect(await listConsultancies(db)).toHaveLength(1);
    const waiting = await waitingLinks(db);
    expect(waiting.map((link) => link.studentId)).toEqual([student("waiting")]);
  });

  it("has published Express and Module Tests of Reading, Listening and Writing", async () => {
    const kinds = (await publishedTests(database().db)).map(
      (test) => `${test.module} ${test.kind}`,
    );
    for (const part of ["reading", "listening", "writing"])
      expect(kinds).toEqual(expect.arrayContaining([`${part} express`, `${part} module`]));
    expect(kinds.length).toBeGreaterThanOrEqual(8);
  });

  it("has a Test the Basic Student took twice, and a Writing Marking queued for the worker", async () => {
    const taken = await finishedAttempts(database().db, student("basic"));
    expect(taken).toHaveLength(2);
    expect(new Set(taken.map((attempt) => attempt.testId)).size).toBe(1);
    const jobs = await queue.fetch(MARK_WRITING.name, { batchSize: 10 });
    expect(jobs).toHaveLength(2);
    expect(await readSetting(database().db, "aiProvider")).not.toBeNull();
  });

  it("has support tickets Open, In progress and Resolved", async () => {
    const tickets = await adminTickets(database().db, { studentId: student("basic") });
    expect(tickets.map((ticket) => ticket.status).sort()).toEqual([
      "in-progress",
      "open",
      "resolved",
    ]);
  });
});

describe("the demo's own Tests", () => {
  it("are packed from docs/demo-tests as they are now (run `pnpm demo-tests` after a change)", () => {
    const packed = readFileSync(path.join(ROOT, "src/bin/seed/demo-tests.json"), "utf8");
    expect(packed).toBe(demoTestsJson());
  });

  it.each(readdirSync(DEMO_TESTS))("%s is accepted by the format's checker", (folder) => {
    expect(runChecker(path.join(DEMO_TESTS, folder)).result).toBe("ACCEPTED");
  });
});
