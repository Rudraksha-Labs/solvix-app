import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import {
  addAnswer,
  addGroup,
  blankListening,
  blankWork,
  changeGroupFields,
  changeParagraphs,
  changeQuestionFields,
  changePartTimes,
  changeRecording,
  changeTask,
  changeTop,
  chooseAnswer,
  KIND_CHOICE_PROBLEM,
  newQuestion,
  sameValue,
  toTestFile,
  type Work,
} from "@/lib/test-form";
import { testFileSchema } from "@/lib/test-format";
import { zipFiles } from "@/lib/zip";
import type { Uploader } from "@/modules/files";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import { checkZip, formatFolders } from "@tests/support/format-checker";
import { playingVideos, videosSaying } from "@tests/support/videos";

import {
  addWorkFile,
  checkOneVideo,
  chooseListeningKind,
  createTest,
  deleteTest,
  exportTest,
  importTests,
  listTests,
  publishTest,
  saveTestWork,
  startVersion,
  testForAdmin,
  testVersion,
  testWorkFor,
  workAddresses,
} from "./index";

/**
 * Ticket 29 (stories 215 to 225; ADR 0009): a Test built by hand. Its work is kept as a Draft at
 * every save, even unfinished; it becomes the Test's content only when the format accepts it,
 * following the version rule; pictures and recordings come from the form; a Test built in the
 * form and downloaded imports again unchanged. Through the module's interface, against a real
 * PostgreSQL, with the store and YouTube faked at their ports.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-04T06:00:00Z");
const READING_EXAMPLE = "reading-express-rooftop-gardens";

let store: FakeStorage;
let admin: Uploader;

beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(
    sql`truncate tests, test_imports, files, notifications, admin_actions, users, recording_checks cascade`,
  );
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, active, created_at, updated_at)
        VALUES ('An Admin', ${`${randomUUID()}@example.com`}, 'admin', true, now(), now())
        RETURNING id`,
  );
  admin = { userId: rows[0]?.id ?? "", role: "admin" };
});

const db = () => database().db;
const q0 = { section: 0, group: 0, question: 0 };

/** A whole Reading Express Test, built with the form's changes. */
function readingWork(title = "Rivers of the plain"): Work {
  let work = changeTop(blankWork("reading", "express"), { title, minutes: 8 });
  work = changeParagraphs(work, 0, () => ["The river floods each spring.", "Farmers plant after."]);
  if (work.module !== "reading") throw new Error("not reading");
  work = { ...work, passages: work.passages.map((passage) => ({ ...passage, title: "A river" })) };
  work = addGroup(work, 0, "true_false_not_given");
  work = changeQuestionFields(work, q0, { prompt: "The river floods in spring.", source: "A" });
  return chooseAnswer(work, q0, "TRUE");
}

function writingWork(image = "chart.png"): Work {
  let work = changeTop(blankWork("writing", "express"), { title: "A short task" });
  work = changeTask(work, 0, { text: "Describe the chart.", image, minWords: 50 });
  return changeTask(work, 0, { modelAnswer: "The chart shows a rise. ".repeat(20) });
}

async function made(module: Work["module"], kind: Work["kind"] = "express"): Promise<string> {
  return createTest(db(), { adminId: admin.userId, module, kind, at: NOW });
}

function save(testId: string, work: Work) {
  return saveTestWork(db(), { adminId: admin.userId, testId, work, at: NOW });
}

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

async function png(): Promise<Uint8Array> {
  const made = sharp({ create: { width: 8, height: 6, channels: 3, background: "#7b5cff" } });
  return new Uint8Array(await made.png().toBuffer());
}

function upload(testId: string, name: string, bytes: Uint8Array) {
  return addWorkFile(db(), store.storage, { admin, testId, name, stream: once(bytes), at: NOW });
}

describe("starting a Test by hand (story 215)", () => {
  it("makes a Draft with an empty form of its Module and Test Kind, and no version yet", async () => {
    const testId = await made("reading", "module");
    const opened = await testWorkFor(db(), testId);
    expect(opened).toMatchObject({
      module: "reading",
      kind: "module",
      state: "draft",
      version: null,
    });
    expect(opened?.work).toEqual(blankWork("reading", "module"));
    expect(opened?.problems).toContain("The title is missing or empty");
    expect(await testForAdmin(db(), testId)).toBeNull();
    const [row] = await listTests(db(), {});
    expect(row).toMatchObject({
      id: testId,
      title: "",
      state: "draft",
      size: "0 of 40 questions",
      recording: null,
    });
    expect(row?.problems).toContain("The title is missing or empty");
    const { rows } = await db().execute<{ what: string }>(sql`SELECT what FROM admin_actions`);
    expect(rows.map((item) => item.what)).toEqual(["made the Test by hand"]);
  });

  it("gives nothing for an unknown or malformed id", async () => {
    expect(await testWorkFor(db(), randomUUID())).toBeNull();
    expect(await testWorkFor(db(), "1; drop table tests")).toBeNull();
  });
});

describe("saving the form (stories 216 and 223)", () => {
  it("keeps unfinished work as a Draft, and refuses publishing with its problems", async () => {
    const testId = await made("reading");
    const unfinished = changeTop(blankWork("reading", "express"), { title: "Half done" });
    const saved = await save(testId, unfinished);
    expect(saved).toMatchObject({ ok: true, version: null });
    expect(saved.ok && saved.problems.some((line) => line.startsWith("Passage 1"))).toBe(true);
    expect((await testWorkFor(db(), testId))?.work).toEqual(unfinished);
    const published = await publishTest(db(), { adminId: admin.userId, testId, at: NOW });
    expect(published).toMatchObject({ ok: false, reason: "incomplete" });
    expect((await listTests(db(), {}))[0]?.title).toBe("Half done");
  });

  it("writes whole work as the Test's content, which then publishes", async () => {
    const testId = await made("reading");
    const work = readingWork();
    expect(await save(testId, work)).toMatchObject({ ok: true, version: 1, problems: [] });
    const page = await testForAdmin(db(), testId);
    expect(sameValue(page?.content, toTestFile(work))).toBe(true);
    expect(await publishTest(db(), { adminId: admin.userId, testId, at: NOW })).toMatchObject({
      ok: true,
    });
    expect((await startVersion(db(), testId))?.test.title).toBe("Rivers of the plain");
  });

  it("refuses a change of Module or Test Kind, and an unknown Test", async () => {
    const testId = await made("reading");
    expect(await save(testId, blankWork("writing", "express"))).toEqual({
      ok: false,
      reason: "locked",
    });
    expect(await save(testId, blankWork("reading", "module"))).toEqual({
      ok: false,
      reason: "locked",
    });
    expect(await save(randomUUID(), readingWork())).toEqual({ ok: false, reason: "not_found" });
    expect((await testWorkFor(db(), testId))?.work).toEqual(blankWork("reading", "express"));
  });

  it("follows the version rule when a published Test is edited (ticket 18)", async () => {
    const testId = await made("reading");
    await save(testId, readingWork());
    await publishTest(db(), { adminId: admin.userId, testId, at: NOW });
    expect(await save(testId, readingWork("Rivers, again"))).toMatchObject({ version: 1 });
    const started = await startVersion(db(), testId);
    expect(await save(testId, readingWork("Rivers, changed"))).toMatchObject({ version: 2 });
    expect((await testVersion(db(), started?.versionId ?? ""))?.test.title).toBe("Rivers, again");
    const unfinished = changeTop(readingWork(), { title: "" });
    expect(await save(testId, unfinished)).toMatchObject({ version: 2 });
    expect((await startVersion(db(), testId))?.test.title).toBe("Rivers, changed");
    expect((await listTests(db(), {}))[0]?.problems).toContain("The title is missing or empty");
  });
});

describe("opening an imported Test in the form (story 224)", () => {
  it("opens a Test the form can hold, unchanged, and saving it changes nothing", async () => {
    const example = formatFolders("examples").find((folder) => folder.name === READING_EXAMPLE);
    const report = await importTests(db(), store.storage, {
      admin,
      zip: zipFiles(
        Object.entries(example?.files ?? {}).map(([name, bytes]) => ({ name: `r/${name}`, bytes })),
      ),
      sourceName: "r.zip",
      at: NOW,
      checkVideo: playingVideos,
    });
    const testId = report.tests[0]?.testId ?? "";
    const opened = await testWorkFor(db(), testId);
    expect(opened).toMatchObject({ version: 1, problems: [] });
    const work = opened?.work ?? null;
    if (work === null) throw new Error("not opened");
    expect(await save(testId, work)).toMatchObject({ ok: true, version: 1 });
  });
});

describe("pictures and recordings from the form (stories 219 to 222)", () => {
  it("keeps a Writing picture, shows it, and links it when the work names it", async () => {
    const testId = await made("writing");
    expect(await upload(testId, "chart.png", await png())).toEqual({ ok: true, name: "chart.png" });
    const addresses = await workAddresses(db(), store.storage, { testId, at: NOW });
    expect(addresses.map((item) => item.name)).toEqual(["chart.png"]);
    expect(addresses[0]?.url).not.toContain("chart.png");
    expect(await save(testId, writingWork())).toMatchObject({ ok: true, version: 1, problems: [] });
    expect((await testForAdmin(db(), testId))?.files).toEqual([
      { name: "chart.png", kind: "image", present: true },
    ]);
    expect(await publishTest(db(), { adminId: admin.userId, testId, at: NOW })).toMatchObject({
      ok: true,
    });
  });

  it("says a picture is missing until it is uploaded", async () => {
    const testId = await made("writing");
    const saved = await save(testId, writingWork("later.png"));
    expect(saved).toMatchObject({
      ok: true,
      version: 1,
      problems: ["These files are missing: later.png"],
    });
    await upload(testId, "later.png", await png());
    expect(await save(testId, writingWork("later.png"))).toMatchObject({
      version: 1,
      problems: [],
    });
  });

  it("refuses the wrong kind, a disguised file, a bad name and an unknown Test", async () => {
    const writing = await made("writing");
    const reading = await made("reading");
    expect(await upload(writing, "part.mp3", AUDIO.mp3)).toMatchObject({
      ok: false,
      reason: "refused",
    });
    expect(await upload(writing, "chart.png", new TextEncoder().encode("<script>"))).toMatchObject({
      ok: false,
      reason: "refused",
    });
    expect(await upload(writing, "../chart.png", await png())).toMatchObject({
      ok: false,
      reason: "refused",
    });
    expect(await upload(reading, "part.mp3", AUDIO.mp3)).toMatchObject({
      ok: false,
      reason: "refused",
    });
    expect(await upload(randomUUID(), "chart.png", await png())).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(store.keys()).toEqual([]);
  });

  it("keeps a diagram's picture for Reading and Listening, and publishes once it is there", async () => {
    const testId = await made("reading");
    let work = addGroup(readingWork(), 0, "diagram_label_completion");
    const label = { section: 0, group: 1, question: 0 };
    work = changeQuestionFields(work, label, { prompt: "Label 2" });
    work = addAnswer(work, label, "valve", newQuestion("diagram_label_completion")).work;
    work = changeGroupFields(work, { section: 0, group: 1 }, { image: "passage-1-diagram.png" });
    expect(await save(testId, work)).toMatchObject({
      ok: true,
      problems: ["These files are missing: passage-1-diagram.png"],
    });
    expect(await upload(testId, "passage-1-diagram.png", await png())).toEqual({
      ok: true,
      name: "passage-1-diagram.png",
    });
    expect(await save(testId, work)).toMatchObject({ ok: true, problems: [] });
    expect(await publishTest(db(), { adminId: admin.userId, testId, at: NOW })).toMatchObject({
      ok: true,
    });
    const listening = await made("listening");
    expect(await upload(listening, "part-1-diagram.png", await png())).toMatchObject({ ok: true });
  });

  it("checks a Listening part's YouTube link and keeps its audio file", async () => {
    const testId = await made("listening");
    let work = changeTop(blankListening(), { title: "Joining" });
    work = addGroup(work, 0, "sentence_completion");
    work = changeQuestionFields(work, q0, { prompt: "The library opens at ____." });
    work = addAnswer(work, q0, "nine", {
      prompt: "",
      options: [],
      answers: [],
      explanation: "",
      source: "",
      whyNot: {},
    }).work;
    work = changeRecording(work, { youtube: "abcdefghijk" });
    work = changePartTimes(work, 0, { from: "0:00", to: "4:30" });
    const saved = await save(testId, work);
    expect(saved).toMatchObject({
      ok: true,
      version: 1,
      problems: [KIND_CHOICE_PROBLEM, "The recording: the YouTube video has not been checked yet"],
    });
    const said = videosSaying({
      abcdefghijk: { state: "broken", problem: "the YouTube video is private or removed" },
    });
    expect(
      await checkOneVideo({ db: db(), checkVideo: said.check, at: NOW }, "abcdefghijk"),
    ).toMatchObject({ state: "broken" });
    expect((await testWorkFor(db(), testId))?.problems).toEqual([
      KIND_CHOICE_PROBLEM,
      "The recording: the YouTube video is private or removed",
    ]);
    expect(await upload(testId, "part-1.mp3", AUDIO.mp3)).toEqual({ ok: true, name: "part-1.mp3" });
    work = changeRecording(work, { source: "audio", audio: "part-1.mp3" });
    expect(await save(testId, work)).toMatchObject({ version: 1, problems: [KIND_CHOICE_PROBLEM] });
  });

  it("lets go of the form's files when the Test is deleted", async () => {
    const testId = await made("writing");
    await upload(testId, "chart.png", await png());
    expect(store.keys()).toHaveLength(1);
    expect(
      await deleteTest(db(), store.storage, { adminId: admin.userId, testId, at: NOW }),
    ).toEqual({ ok: true });
    expect(store.keys()).toEqual([]);
  });
});

describe("a Test built in the form, downloaded, imports again unchanged", () => {
  it.each([
    ["reading", () => readingWork()],
    ["writing", () => writingWork()],
  ] as const)("%s", async (module, build) => {
    const testId = await made(module);
    if (module === "writing") await upload(testId, "chart.png", await png());
    await save(testId, build());
    const download = await exportTest(db(), store.storage, testId);
    if (download === null) throw new Error("no download");
    expect(checkZip(download.bytes).result).toBe("ACCEPTED");
    const report = await importTests(db(), store.storage, {
      admin,
      zip: download.bytes,
      sourceName: download.fileName,
      at: NOW,
      checkVideo: playingVideos,
    });
    const again = await testForAdmin(db(), report.tests[0]?.testId ?? "");
    expect(sameValue(again?.content, testFileSchema.parse(toTestFile(build())))).toBe(true);
    expect(again?.problems).toEqual([]);
  });
});

// Ticket 03 (spec "No repeats"): saving from the form is refused when the work would repeat a
// recording another Test uses, naming it; nothing is kept.
describe("saving work that repeats another Test's recording", () => {
  function listeningWork(video: string): Work {
    let work = changeTop(blankListening(), { title: "Joining" });
    work = addGroup(work, 0, "sentence_completion");
    work = changeQuestionFields(work, q0, { prompt: "The library opens at ____." });
    const empty = { prompt: "", options: [], answers: [], explanation: "", source: "", whyNot: {} };
    work = addAnswer(work, q0, "nine", empty).work;
    work = changeRecording(work, { youtube: video });
    return changePartTimes(work, 0, { from: "0:00", to: "4:30" });
  }

  it("refuses it, keeps the work as it was, and says which Test uses the video", async () => {
    const testId = await made("listening");
    await save(testId, listeningWork("abcdefghijk"));
    await chooseListeningKind(db(), { adminId: admin.userId, testId, kind: "express", at: NOW });
    const kept = (await testWorkFor(db(), testId))?.work;
    if (kept?.module !== "listening") throw new Error("not kept");
    const town = { ...toTestFile(kept), kind: "module", title: "Around town" };
    await db().execute(
      sql`WITH made AS (
            INSERT INTO tests (module, kind, title, state, created_by, created_at, updated_at)
            VALUES ('listening', 'module', 'Around town', 'draft', ${admin.userId}, now(), now())
            RETURNING id)
          INSERT INTO test_versions (test_id, number, content, created_at)
          SELECT id, 1, ${JSON.stringify(town)}::jsonb, now() FROM made`,
    );
    const moved = changeRecording(kept, { youtube: "zyxwvutsrqp" });
    expect(await save(testId, moved)).toMatchObject({ ok: true });
    expect(await save(testId, changeRecording(moved, { youtube: "abcdefghijk" }))).toEqual({
      ok: false,
      reason: "repeats",
      problems: [
        'The recording: this video is already used by a Module Mock, "Around town"; a recording is used by Express Mocks or Module Mocks, never both',
      ],
    });
    const after = (await testWorkFor(db(), testId))?.work;
    expect(after?.module === "listening" ? after.recording : null).toMatchObject({
      youtube: "zyxwvutsrqp",
    });
  });
});
