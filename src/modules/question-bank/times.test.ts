import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import type { Uploader } from "@/modules/files";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { playingVideos } from "@tests/support/videos";

import { changeListeningTimes, importTests, listeningTimes } from "./index";

/**
 * Spec story 29 (decision 204): every time can be edited later, on an imported Draft too, even
 * one the entry form cannot hold. Each part's start and end are changed together and checked as
 * the format checks them; the version rule applies. Against a real PostgreSQL.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-12T06:00:00Z");
const admin: Uploader = { userId: randomUUID(), role: "admin" };

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, test_imports, files cascade`);
});

async function imported(name: string, change: (json: string) => string = (json) => json) {
  const folder = formatFolders("templates").find((item) => item.name === name);
  const json = change(new TextDecoder().decode(folder?.files["test.json"]));
  const report = await importTests(database().db, fakeStorage().storage, {
    admin,
    zip: zipFiles([{ name: `${name}/test.json`, bytes: new TextEncoder().encode(json) }]),
    sourceName: "upload.zip",
    at: NOW,
    checkVideo: playingVideos,
  });
  return report.tests[0]?.testId ?? "";
}

const onVideo = (json: string): string => json.replace("REPLACE_WITH_VIDEO_ID", "abcdefghijk");
const change = (testId: string, times: readonly { from: string; to: string }[]) =>
  changeListeningTimes(database().db, { adminId: admin.userId, testId, times, at: NOW });

describe("each part's times, changed without the form", () => {
  it("reads them, and keeps new ones as the newest version", async () => {
    const testId = await imported("listening-module", onVideo);
    expect(await listeningTimes(database().db, testId)).toEqual([
      { from: "0:00", to: "6:30" },
      { from: "6:30", to: "13:00" },
      { from: "13:00", to: "20:30" },
      { from: "20:30", to: "28:15" },
    ]);
    const times = [
      { from: "0:05", to: "6:40" },
      { from: "6:40", to: "13:10" },
      { from: "13:10", to: "20:40" },
      { from: "20:40", to: "28:20" },
    ];
    expect(await change(testId, times)).toMatchObject({ ok: true });
    expect(await listeningTimes(database().db, testId)).toEqual(times);
  });

  it("refuses times the format refuses, and a list of the wrong length, keeping the old ones", async () => {
    const testId = await imported("listening-module", onVideo);
    const before = await listeningTimes(database().db, testId);
    const backwards = (before ?? []).map((part, index) =>
      index === 1 ? { from: "13:00", to: "6:30" } : part,
    );
    const refused = await change(testId, backwards);
    expect(refused).toMatchObject({ ok: false, reason: "refused" });
    expect(refused.ok ? [] : "problems" in refused ? refused.problems : []).not.toEqual([]);
    expect(await change(testId, (before ?? []).slice(0, 2))).toEqual({
      ok: false,
      reason: "refused",
      problems: ["Give a start and an end for each of the 4 parts"],
    });
    expect(await listeningTimes(database().db, testId)).toEqual(before);
  });

  it("has no times for a Test that is not Listening, or an unknown one", async () => {
    const testId = await imported("reading-module");
    expect(await listeningTimes(database().db, testId)).toBeNull();
    expect(await change(testId, [])).toEqual({ ok: false, reason: "not_found" });
    expect(await listeningTimes(database().db, randomUUID())).toBeNull();
  });
});
