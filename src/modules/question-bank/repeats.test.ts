import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { AUDIO } from "@tests/support/file-fixtures";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import type { Uploader } from "@/modules/files";

import { importTests, listTests, publishTest, type ImportReport } from "./index";

/**
 * Ticket 03 (decision 204; spec stories 18 and 19): no repeats. A YouTube video is used by
 * Express Mocks or by Module Mocks, never both, and two Express Mocks never use overlapping
 * times of it. Through the module's interface, against a real PostgreSQL.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-12T06:00:00Z");
const admin: Uploader = { userId: randomUUID(), role: "admin" };
const VIDEO = "abcdefghijk";
const TEMPLATE = formatFolders("templates").find((folder) => folder.name === "listening-module");

let store: FakeStorage;
beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(sql`truncate tests, test_imports, files cascade`);
});

type Part = { readonly from: string; readonly to: string };

/** The listening-module template's questions, on this video, these parts, this kind. */
function listeningFile(kind: "express" | "module", title: string, parts: readonly Part[]): unknown {
  const raw: unknown = JSON.parse(new TextDecoder().decode(TEMPLATE?.files["test.json"]));
  const listening: unknown = Reflect.get(
    typeof raw === "object" && raw !== null ? raw : {},
    "listening",
  );
  const all: unknown = Reflect.get(
    typeof listening === "object" && listening !== null ? listening : {},
    "parts",
  );
  const groupsOf = (index: number): unknown =>
    Array.isArray(all) ? Reflect.get(all[index] ?? {}, "groups") : [];
  return {
    format: 2,
    module: "listening",
    kind,
    title,
    listening: {
      recording: { youtube: VIDEO },
      parts: parts.map((part, index) => ({ ...part, groups: groupsOf(index) })),
    },
  };
}

type Extra = { readonly name: string; readonly bytes: Uint8Array };

async function imported(json: unknown, extra: readonly Extra[] = []): Promise<ImportReport> {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  const folder = `t-${randomUUID()}`;
  const files = [{ name: "test.json", bytes }, ...extra];
  return importTests(database().db, store.storage, {
    admin,
    zip: zipFiles(files.map((file) => ({ name: `${folder}/${file.name}`, bytes: file.bytes }))),
    sourceName: "upload.zip",
    at: NOW,
    checkVideo: playingVideos,
  });
}

const FOUR: readonly Part[] = [
  { from: "0:00", to: "6:30" },
  { from: "6:30", to: "13:00" },
  { from: "13:00", to: "20:30" },
  { from: "20:30", to: "28:15" },
];

describe("a video used by Express Mocks or by Module Mocks, never both", () => {
  it("refuses an Express file on a Module Mock's video, naming it, and keeps nothing", async () => {
    await imported(listeningFile("module", "Academic Listening 1", FOUR));
    const report = await imported(listeningFile("express", "ABC", FOUR.slice(0, 1)));
    expect(report.tests).toEqual([
      expect.objectContaining({
        outcome: "refused",
        problems: [
          'The recording: this video is already used by a Module Mock, "Academic Listening 1"; a recording is used by Express Mocks or Module Mocks, never both',
        ],
      }),
    ]);
    expect(await listTests(database().db, { module: "listening" })).toHaveLength(1);
  });

  it("refuses a Module file on an Express Mock's video", async () => {
    await imported(listeningFile("express", "ABC", FOUR.slice(0, 1)));
    const report = await imported(listeningFile("module", "Academic Listening 1", FOUR));
    expect(report.tests[0]?.problems).toEqual([
      'The recording: this video is already used by an Express Mock, "ABC"; a recording is used by Express Mocks or Module Mocks, never both',
    ]);
  });
});

describe("Express Mocks never use overlapping times of one video", () => {
  it("takes Express Mocks on separate times of one video", async () => {
    await imported(listeningFile("express", "ABC", FOUR.slice(0, 2)));
    const report = await imported(
      listeningFile("express", "DEF", [{ from: "13:00", to: "19:00" }]),
    );
    expect(report.tests.map((test) => test.outcome)).toEqual(["accepted"]);
  });

  it("refuses times that overlap another Express Mock's, naming it", async () => {
    await imported(listeningFile("express", "ABC", FOUR.slice(0, 2)));
    const report = await imported(
      listeningFile("express", "DEF", [{ from: "12:00", to: "18:00" }]),
    );
    expect(report.tests[0]?.problems).toEqual([
      'Part 1: its times overlap "ABC (Part 2)", which uses the same video',
    ]);
  });

  it("refuses the same Express file imported a second time, so no copies are made", async () => {
    await imported(listeningFile("express", "ABC", FOUR));
    const again = await imported(listeningFile("express", "ABC", FOUR));
    expect(again.tests).toEqual([expect.objectContaining({ outcome: "refused" })]);
    expect(again.tests[0]?.problems).toContain(
      'Part 1: its times overlap "ABC (Part 1)", which uses the same video',
    );
    expect(await listTests(database().db, { module: "listening" })).toHaveLength(4);
  });

  it("never compares the parts of one file with each other", async () => {
    const report = await imported(listeningFile("express", "ABC", FOUR));
    expect(report.tests.map((test) => test.title)).toHaveLength(4);
    expect(report.tests.flatMap((test) => test.problems)).toEqual([]);
  });
});

describe("publishing (story 226)", () => {
  it("refuses to publish a Test whose video another kind of Test has since used", async () => {
    const report = await imported(listeningFile("module", "Academic Listening 1", FOUR));
    const testId = report.tests[0]?.testId ?? "";
    await database().db.execute(
      sql`INSERT INTO tests (module, kind, title, state, created_by, created_at, updated_at)
          VALUES ('listening', 'express', 'Hand made', 'draft', ${admin.userId}, now(), now())`,
    );
    await database().db.execute(
      sql`INSERT INTO test_versions (test_id, number, content, created_at)
          SELECT id, 1, ${JSON.stringify(listeningFile("express", "Hand made", FOUR.slice(0, 1)))}::jsonb, now()
          FROM tests WHERE title = 'Hand made'`,
    );
    const result = await publishTest(database().db, { adminId: admin.userId, testId, at: NOW });
    expect("problems" in result ? result.problems : []).toContain(
      'The recording: this video is already used by an Express Mock, "Hand made"; a recording is used by Express Mocks or Module Mocks, never both',
    );
  });
});

/** The same file on an audio file of this name, sent with it. */
function onRecording(json: unknown, recording: Readonly<Record<string, string>>): unknown {
  const whole: object = typeof json === "object" && json !== null ? json : {};
  const listening: unknown = Reflect.get(whole, "listening");
  const inner: object = typeof listening === "object" && listening !== null ? listening : {};
  return { ...whole, listening: { ...inner, recording } };
}

const onAudio = (json: unknown, name: string): unknown => onRecording(json, { audio: name });

describe("an audio file, known by its content (spec: video id or audio file's content)", () => {
  it("refuses a Module file whose audio has an Express Mock's content, under another name", async () => {
    const express = onAudio(listeningFile("express", "ABC", FOUR.slice(0, 1)), "club.mp3");
    await imported(express, [{ name: "club.mp3", bytes: AUDIO.mp3 }]);
    const whole = onAudio(listeningFile("module", "Academic Listening 1", FOUR), "town.mp3");
    const report = await imported(whole, [{ name: "town.mp3", bytes: AUDIO.mp3 }]);
    expect(report.tests[0]?.problems).toEqual([
      'The recording: this audio file is already used by an Express Mock, "ABC"; a recording is used by Express Mocks or Module Mocks, never both',
    ]);
  });

  it("takes a Module file on an audio file of other content", async () => {
    const express = onAudio(listeningFile("express", "ABC", FOUR.slice(0, 1)), "club.mp3");
    await imported(express, [{ name: "club.mp3", bytes: AUDIO.mp3 }]);
    const whole = onAudio(listeningFile("module", "Academic Listening 1", FOUR), "town.m4a");
    const report = await imported(whole, [{ name: "town.m4a", bytes: AUDIO.m4a }]);
    expect(report.tests[0]?.outcome).not.toBe("refused");
  });
});

describe("each Test by its newest version", () => {
  it("does not hold a video against a Test whose newest version plays another one", async () => {
    await imported(listeningFile("module", "Academic Listening 1", FOUR));
    const moved = onRecording(listeningFile("module", "Academic Listening 1", FOUR), {
      youtube: "zyxwvutsrqp",
    });
    await database().db.execute(
      sql`INSERT INTO test_versions (test_id, number, content, created_at)
          SELECT id, 2, ${JSON.stringify(moved)}::jsonb, now() FROM tests`,
    );
    const report = await imported(listeningFile("express", "ABC", FOUR.slice(0, 1)));
    expect(report.tests[0]?.outcome).not.toBe("refused");
  });
});
