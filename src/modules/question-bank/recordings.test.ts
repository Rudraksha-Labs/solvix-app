import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { activeAdminEmails } from "@/modules/accounts";
import type { Uploader } from "@/modules/files";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import { memoryLogger } from "@tests/support/memory-logger";
import { PLAYING, videosSaying, type FakeVideos } from "@tests/support/videos";

import {
  addMissingFile,
  checkTestRecordings,
  importTests,
  listTests,
  publishedTests,
  publishTest,
  RECORDING_CHECKS,
  recordingAddresses,
  recordingChecksJob,
  startVersion,
  testForAdmin,
  unplayableTests,
  type RecordingsMailRequest,
  type VideoFacts,
} from "./index";

/**
 * Ticket 26 (stories 209, 220, 222, 226 and 233; ADR 0005): Listening Tests in the Question
 * Bank. YouTube videos are checked when imported and when an Admin asks; each part says whether
 * its recording plays; publishing needs every recording to play; the daily check marks a broken
 * recording, stops new Attempts on it and emails the Admins. Through the module's interface,
 * against a real PostgreSQL, with the store and YouTube faked at their ports.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-10T06:00:00Z");
const NEXT_DAY = new Date("2026-12-11T00:45:00Z");
const GONE: VideoFacts = { state: "broken", problem: "the YouTube video is private or removed" };

let store: FakeStorage;
let videos: FakeVideos;
let admin: Uploader;

async function person(role: "student" | "admin", active = true): Promise<string> {
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, active, created_at, updated_at)
        VALUES ('Someone', ${`${randomUUID()}@example.com`}, ${role}, ${active}, now(), now())
        RETURNING id`,
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error("no user");
  return id;
}

beforeEach(async () => {
  store = fakeStorage();
  videos = videosSaying();
  await database().db.execute(
    sql`truncate tests, test_imports, files, recording_checks, notifications, admin_actions, users cascade`,
  );
  admin = { userId: await person("admin"), role: "admin" };
});

function choiceGroup(from: number, count: number): unknown {
  return {
    type: "multiple_choice",
    instruction: "Choose the correct letter, A, B or C.",
    questions: Array.from({ length: count }, (_, index) => ({
      number: from + index,
      prompt: `Question ${String(from + index)}?`,
      options: [
        { id: "A", text: "One" },
        { id: "B", text: "Two" },
        { id: "C", text: "Three" },
      ],
      answers: ["B"],
      explanation: "It is said at the start.",
      source: "0:42",
    })),
  };
}

type Recording = { readonly audio: string } | { readonly youtube: string };

/** A Listening Module Test with these four recordings, ten questions each. */
function moduleTest(recordings: readonly Recording[], title = "Listening in full"): unknown {
  return {
    format: 2,
    module: "listening",
    kind: "module",
    title,
    minutes: 40,
    listening: {
      checkMinutes: 2,
      parts: recordings.map((recording, index) => ({
        recording,
        groups: [choiceGroup(index * 10 + 1, 10)],
      })),
    },
  };
}

const MIXED: readonly Recording[] = [
  { audio: "part-1.mp3" },
  { youtube: "abcdefghijk" },
  { audio: "part-3.mp3" },
  { youtube: "Zyxwvutsrqp" },
];

async function imported(json: unknown, audio: readonly string[]): Promise<string> {
  const folder = `t-${randomUUID()}`;
  const report = await importTests(database().db, store.storage, {
    admin,
    zip: zipFiles([
      { name: `${folder}/test.json`, bytes: new TextEncoder().encode(JSON.stringify(json)) },
      ...audio.map((name) => ({ name: `${folder}/${name}`, bytes: AUDIO.mp3 })),
    ]),
    sourceName: `${folder}.zip`,
    at: NOW,
    checkVideo: videos.check,
  });
  const testId = report.tests[0]?.testId;
  if (typeof testId !== "string") throw new Error("not imported");
  return testId;
}

async function published(json: unknown, audio: readonly string[]): Promise<string> {
  const testId = await imported(json, audio);
  const result = await publishTest(database().db, { adminId: admin.userId, testId, at: NOW });
  if (!result.ok) throw new Error(`not published: ${JSON.stringify(result)}`);
  return testId;
}

async function adminTest(testId: string) {
  const test = await testForAdmin(database().db, testId);
  if (test === null) throw new Error("no test");
  return test;
}

async function rowOf(testId: string) {
  const rows = await listTests(database().db, { module: "listening" });
  return rows.find((row) => row.id === testId);
}

const deps = (at = NOW) => ({
  db: database().db,
  storage: store.storage,
  checkVideo: videos.check,
  at,
});

describe("importing a Listening Test with its recordings (stories 211, 220 and 222)", () => {
  it("keeps the audio files, checks each YouTube video once, and says each part plays", async () => {
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    expect(videos.asked()).toEqual(["abcdefghijk", "Zyxwvutsrqp"]);
    const test = await adminTest(testId);
    expect(test.recordings).toMatchObject([
      { part: 1, source: "audio", ref: "part-1.mp3", state: "plays" },
      {
        part: 2,
        source: "youtube",
        ref: "abcdefghijk",
        state: "plays",
        seconds: 252,
        listed: "unlisted",
      },
      { part: 3, source: "audio", ref: "part-3.mp3", state: "plays" },
      { part: 4, source: "youtube", ref: "Zyxwvutsrqp", state: "plays" },
    ]);
    expect(test.problems).toEqual([]);
    expect((await rowOf(testId))?.recording).toBe("plays");
  });

  it("never asks YouTube about the template's placeholder", async () => {
    const recordings = [...MIXED.slice(0, 3), { youtube: "REPLACE_WITH_VIDEO_ID" }];
    const testId = await imported(moduleTest(recordings), ["part-1.mp3", "part-3.mp3"]);
    expect(videos.asked()).toEqual(["abcdefghijk"]);
    expect((await adminTest(testId)).recordings[3]?.state).toBe("missing");
  });

  it("says a broken video cannot be played, and publishing is refused with the part named", async () => {
    videos.set("Zyxwvutsrqp", GONE);
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    const test = await adminTest(testId);
    expect(test.recordings[3]).toMatchObject({ state: "broken", problem: GONE.problem });
    expect(test.problems).toEqual(["Part 4: the YouTube video is private or removed"]);
    expect((await rowOf(testId))?.recording).toBe("broken");
    expect(await publishTest(database().db, { adminId: admin.userId, testId, at: NOW })).toEqual({
      ok: false,
      reason: "incomplete",
      problems: ["Part 4: the YouTube video is private or removed"],
    });
  });

  it("cannot publish a video YouTube could not be asked about, until it is checked again", async () => {
    videos.set("abcdefghijk", { state: "unknown" });
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    expect((await adminTest(testId)).problems).toEqual([
      "Part 2: the YouTube video has not been checked yet",
    ]);
    expect((await rowOf(testId))?.recording).toBe("unchecked");
    const by = { adminId: admin.userId, testId, at: NOW };
    expect(await publishTest(database().db, by)).toMatchObject({ ok: false });
    videos.set("abcdefghijk", PLAYING);
    const parts = await checkTestRecordings(deps(), testId);
    expect(parts?.map((part) => part.state)).toEqual(["plays", "plays", "plays", "plays"]);
    expect(await publishTest(database().db, by)).toMatchObject({ ok: true });
  });

  it("keeps what was last known when YouTube cannot be asked", async () => {
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    videos.set("abcdefghijk", { state: "unknown" });
    await checkTestRecordings(deps(), testId);
    expect((await adminTest(testId)).recordings[1]?.state).toBe("plays");
  });

  it("lists a missing audio file, which can be added from the Test's page", async () => {
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3"]);
    const test = await adminTest(testId);
    expect(test.recordings[2]).toMatchObject({ state: "missing", fileId: null });
    expect(test.files).toContainEqual({ name: "part-3.mp3", kind: "audio", present: false });
    expect((await rowOf(testId))?.recording).toBe("missing");
    const added = await addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name: "part-3.mp3",
      stream: (async function* () {
        await Promise.resolve();
        yield AUDIO.mp3;
      })(),
      at: NOW,
    });
    expect(added).toEqual({ ok: true });
    expect((await rowOf(testId))?.recording).toBe("plays");
  });

  it("still needs four parts and 40 questions for a Module Test", async () => {
    const testId = await imported(moduleTest(MIXED.slice(0, 3)), ["part-1.mp3", "part-3.mp3"]);
    expect((await adminTest(testId)).problems).toEqual([
      "a Listening Module Test has 4 parts (this has 3)",
      "it has 40 questions (this has 30)",
    ]);
  });

  it("shows nothing about recordings for a Test of another Module", async () => {
    const reading = await listTests(database().db, { module: "reading" });
    expect(reading.every((row) => row.recording === null)).toBe(true);
  });
});

describe("playing a recording from the Test's page (story 220)", () => {
  it("gives a short-lived address for each kept audio file; a YouTube part plays from YouTube", async () => {
    const testId = await imported(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    const test = await adminTest(testId);
    const addresses = await recordingAddresses(database().db, store.storage, {
      parts: test.recordings,
      at: NOW,
    });
    expect(addresses.map((item) => item.part)).toEqual([1, 3]);
    addresses.forEach((item) => {
      expect(item.url).toMatch(/^https:\/\/store\.test\/read\/files\/.+type=audio%2Fmpeg/);
    });
  });
});

describe("the daily check of every published Listening Test (story 233)", () => {
  type Sent = { readonly request: RecordingsMailRequest; readonly correlationId: string };

  function job(sent: Sent[], at = NEXT_DAY) {
    return recordingChecksJob({
      db: database().db,
      storage: store.storage,
      checkVideo: videos.check,
      now: () => at,
      adminEmails: () => activeAdminEmails(database().db),
      sendMail: (request, correlationId) => {
        sent.push({ request, correlationId });
        return Promise.resolve();
      },
    });
  }

  async function run(sent: Sent[] = []) {
    const memory = memoryLogger();
    await job(sent).handle({ correlationId: randomUUID(), data: {} }, memory.logger);
    return { sent, log: memory.text() };
  }

  it("is the recording-checks job, with nothing to give it", () => {
    expect(RECORDING_CHECKS.name).toBe("recording-checks");
  });

  it("checks only published Listening Tests, and tells nobody when every recording plays", async () => {
    const live = await published(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    await imported(moduleTest([...MIXED.slice(0, 3), { youtube: "Draft000001" }]), [
      "part-1.mp3",
      "part-3.mp3",
    ]);
    const before = videos.asked().length;
    const { sent, log } = await run();
    expect(videos.asked().slice(before).sort()).toEqual(["Zyxwvutsrqp", "abcdefghijk"]);
    expect(sent).toEqual([]);
    expect(log).toContain("listening recordings checked");
    expect((await rowOf(live))?.recording).toBe("plays");
  });

  it("marks a removed video in the list, stops new Attempts and emails every active Admin", async () => {
    const testId = await published(moduleTest(MIXED, "<b>Listening</b> 5"), [
      "part-1.mp3",
      "part-3.mp3",
    ]);
    await person("admin", false);
    await person("student");
    videos.set("Zyxwvutsrqp", GONE);
    const { sent, log } = await run();
    expect((await rowOf(testId))?.recording).toBe("broken");
    expect((await adminTest(testId)).problems).toEqual([
      "Part 4: the YouTube video is private or removed",
    ]);
    expect(await publishedTests(database().db)).toEqual([]);
    expect(await startVersion(database().db, testId)).toBeNull();
    expect(sent.map((item) => item.request.to)).toEqual(await activeAdminEmails(database().db));
    expect(sent[0]?.request.message).toEqual({
      template: "recordings-broken",
      data: {
        tests: [
          {
            title: "<b>Listening</b> 5",
            problems: ["Part 4: the YouTube video is private or removed"],
          },
        ],
      },
    });
    expect(log).not.toContain("Listening</b>");
    expect(log).toContain('"broken":1');
  });

  it("emails again each morning until it is fixed, then the Test is back for Students", async () => {
    const testId = await published(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    videos.set("abcdefghijk", GONE);
    expect((await run()).sent).toHaveLength(1);
    expect((await run()).sent).toHaveLength(1);
    videos.set("abcdefghijk", PLAYING);
    expect((await run()).sent).toEqual([]);
    expect((await publishedTests(database().db)).map((test) => test.id)).toEqual([testId]);
  });

  it("lists the published Tests that cannot be played for the admin Overview, without asking YouTube (story 181)", async () => {
    const testId = await published(moduleTest(MIXED, "Listening 9"), ["part-1.mp3", "part-3.mp3"]);
    videos.set("abcdefghijk", GONE);
    await run();
    const before = videos.asked().length;
    expect(await unplayableTests(database().db)).toContainEqual({
      testId,
      title: "Listening 9",
      problems: ["Part 2: the YouTube video is private or removed"],
    });
    expect(videos.asked()).toHaveLength(before);
    videos.set("abcdefghijk", PLAYING);
    await run();
    const after = await unplayableTests(database().db);
    expect(after.map((test) => test.testId)).not.toContain(testId);
  });

  it("finds an audio file gone from the store; adding it again makes it play", async () => {
    const testId = await published(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    store.lose(store.keys().find((item) => item.startsWith("files/")) ?? "");
    const { sent } = await run();
    const test = await adminTest(testId);
    const lost = test.recordings.find((part) => part.state === "broken");
    expect(lost?.problem).toBe("the audio file is no longer in storage: add it again");
    expect(sent[0]?.request.message.data.tests[0]?.problems).toEqual([
      `Part ${String(lost?.part)}: the audio file is no longer in storage: add it again`,
    ]);
    expect(test.files.filter((file) => !file.present).map((file) => file.name)).toEqual([
      lost?.ref,
    ]);
    const added = await addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name: lost?.ref ?? "",
      stream: (async function* () {
        await Promise.resolve();
        yield AUDIO.mp3;
      })(),
      at: NEXT_DAY,
    });
    expect(added).toEqual({ ok: true });
    expect((await rowOf(testId))?.recording).toBe("plays");
    expect((await run()).sent).toEqual([]);
  });

  it("marks nothing when the store cannot be reached", async () => {
    const testId = await published(moduleTest(MIXED), ["part-1.mp3", "part-3.mp3"]);
    store.failReads(true);
    expect((await run()).sent).toEqual([]);
    store.failReads(false);
    expect((await rowOf(testId))?.recording).toBe("plays");
  });
});
