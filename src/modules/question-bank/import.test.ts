import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { zipFiles, type ZipFile } from "@/lib/zip";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import { checkZip, formatFolders } from "@tests/support/format-checker";
import { hostileZip } from "@tests/support/hostile-zip";

import type { Uploader } from "@/modules/files";

import {
  addMissingFile,
  bankCounts,
  importTests,
  bankPage,
  listTests,
  recentImports,
  testForAdmin,
  type ImportReport,
} from "./index";
import { playingVideos } from "@tests/support/videos";

/**
 * Ticket 17: importing Tests (stories 209 to 214; README section 3). Through the module's
 * interface, against a real PostgreSQL, with the file store faked at its port.
 */

const database = freshTestDatabase();
const NOW = new Date("2026-12-03T06:00:00Z");
const admin: Uploader = { userId: randomUUID(), role: "admin" };
const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const EXAMPLES = formatFolders("examples");

let store: FakeStorage;
beforeEach(async () => {
  store = fakeStorage();
  await database().db.execute(sql`truncate tests, test_imports, files cascade`);
});

function example(name: string): Readonly<Record<string, Uint8Array>> {
  const found = EXAMPLES.find((folder) => folder.name === name);
  if (found === undefined) throw new Error(`no example ${name}`);
  return found.files;
}

function folderZip(folder: string, files: Readonly<Record<string, Uint8Array>>): ZipFile[] {
  return Object.entries(files).map(([name, bytes]) => ({ name: `${folder}/${name}`, bytes }));
}

function importZip(zip: Uint8Array, sourceName = "upload.zip"): Promise<ImportReport> {
  return importTests(database().db, store.storage, {
    admin,
    zip,
    sourceName,
    at: NOW,
    checkVideo: playingVideos,
  });
}

const READING = "reading-express-rooftop-gardens";
const WRITING = "writing-module-academic-writing-1";
const LISTENING = "listening-express-joining-the-library";

function testJsonOf(name: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(example(name)["test.json"]));
  if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
  return { ...parsed };
}

async function picture(): Promise<Uint8Array> {
  const made = sharp({ create: { width: 8, height: 6, channels: 3, background: "#7b5cff" } });
  return new Uint8Array(await made.png().toBuffer());
}

describe("importing the example folders (story 211)", () => {
  it.each(EXAMPLES.map((folder) => [folder.name]))(
    "imports %s unchanged, as the checker judges it",
    async (name) => {
      const zip = zipFiles(folderZip(name, example(name)));
      const report = await importZip(zip);
      const checker = checkZip(zip);
      expect(report.tests.map((test) => test.outcome)).toEqual([
        checker.result === "ACCEPTED" ? "accepted" : "draft",
      ]);
      const listed = await listTests(database().db, {});
      expect(listed.map((row) => row.state)).toEqual(["draft"]);
    },
  );

  it("keeps each picture privately under a random name, re-encoded, linked by its name", async () => {
    const report = await importZip(zipFiles(folderZip(WRITING, example(WRITING))));
    const testId = report.tests[0]?.testId ?? "";
    const page = await testForAdmin(database().db, testId);
    expect(page?.files).toEqual([
      { name: "internet-access-chart.png", kind: "image", present: true },
    ]);
    expect(store.keys()).toHaveLength(1);
    expect(store.keys()[0]).toMatch(/^files\/[0-9a-f-]{36}$/);
    expect(store.keys().join()).not.toContain("internet-access-chart");
  });

  it("takes test.json alone, at the zip's top level", async () => {
    const report = await importZip(
      zipFiles([{ name: "test.json", bytes: example(READING)["test.json"] ?? text("") }]),
    );
    expect(report.tests.map((test) => [test.folder, test.outcome])).toEqual([["", "accepted"]]);
  });
});

describe("many Tests in one zip (story 212)", () => {
  it("checks each on its own: one refused never stops the others, and keeps nothing", async () => {
    const broken = { ...testJsonOf(READING), title: "" };
    const zip = zipFiles([
      ...folderZip("a-reading", example(READING)),
      { name: "b-broken/test.json", bytes: text(JSON.stringify(broken)) },
      ...folderZip("c-writing", example(WRITING)),
    ]);
    const report = await importZip(zip);
    expect(report.tests.map((test) => [test.folder, test.outcome])).toEqual([
      ["a-reading", "accepted"],
      ["b-broken", "refused"],
      ["c-writing", "accepted"],
    ]);
    expect(report.tests[1]?.problems).toEqual(['"title" is missing or empty']);
    expect((await bankCounts(database().db)).all).toBe(2);
  });

  it("lists every problem of a refused Test at once, naming the question", async () => {
    const raw = testJsonOf(READING);
    const changed = JSON.stringify(raw)
      .replace('"answers":["TRUE"]', '"answers":[]')
      .replace('"number":2', '"number":1');
    const report = await importZip(zipFiles([{ name: "t/test.json", bytes: text(changed) }]));
    expect(report.tests[0]?.problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Question 1: no accepted answer/),
        expect.stringMatching(/^question number 1 appears more than once/),
      ]),
    );
    expect(report.tests[0]?.title).toBe("Rooftop gardens");
  });

  it("refuses files with no test.json beside them", async () => {
    const report = await importZip(zipFiles([{ name: "loose/chart.png", bytes: await picture() }]));
    expect(report.tests).toEqual([
      expect.objectContaining({
        folder: "loose",
        outcome: "refused",
        problems: ["files with no test.json beside them: chart.png"],
      }),
    ]);
  });
});

// Decision 204 (ticket 02): a Listening Express file of several parts makes one Express Mock for
// each part, named from its one title.
describe("a Listening Express file of four parts", () => {
  /** The example Module Test of one recording, written as an Express file titled "ABC". */
  function expressFile(): Uint8Array {
    const raw = testJsonOf("listening-module-academic-listening-1");
    const parts: unknown = Reflect.get(raw["listening"] ?? {}, "parts");
    const listening = { recording: { audio: "abc.mp3" }, parts };
    return text(JSON.stringify({ ...raw, kind: "express", title: "ABC", listening }));
  }

  it("makes four Draft Express Mocks, ABC (Part 1) to ABC (Part 4), each listed in the report", async () => {
    const report = await importZip(
      zipFiles([
        { name: "abc/test.json", bytes: expressFile() },
        { name: "abc/abc.mp3", bytes: AUDIO.mp3 },
      ]),
    );
    expect(report.tests.map((test) => [test.folder, test.title, test.kind, test.outcome])).toEqual(
      [1, 2, 3, 4].map((n) => ["abc", `ABC (Part ${String(n)})`, "express", "accepted"]),
    );
    const listed = await listTests(database().db, { module: "listening" });
    expect(listed.map((row) => row.title).sort()).toEqual([
      "ABC (Part 1)",
      "ABC (Part 2)",
      "ABC (Part 3)",
      "ABC (Part 4)",
    ]);
  });

  it("gives each its own part and times, its own question numbers, and the one recording (decision 210)", async () => {
    const report = await importZip(
      zipFiles([
        { name: "abc/test.json", bytes: expressFile() },
        { name: "abc/abc.mp3", bytes: AUDIO.mp3 },
      ]),
    );
    const third = await testForAdmin(database().db, report.tests[2]?.testId ?? "");
    const parts = third?.content.module === "listening" ? third.content.listening.parts : [];
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ from: "13:00", to: "20:30" });
    // Part 3 keeps the numbers the file gives it, not 1, 2, 3.
    expect(parts[0]?.groups[0]?.questions[0]?.number).toBeGreaterThan(1);
    expect(third?.files).toEqual([{ name: "abc.mp3", kind: "audio", present: true }]);
    // 7:30 of recording and its 30 seconds of checking time (decision 215).
    expect(third?.minutes).toBe(8);
  });
});

describe("a Test naming a file not uploaded with it (story 213)", () => {
  async function listeningDraft(): Promise<string> {
    const json = example(LISTENING)["test.json"] ?? text("");
    const report = await importZip(zipFiles([{ name: "l/test.json", bytes: json }]));
    expect(report.tests[0]?.reasons).toEqual(["these files are missing: library.mp3"]);
    return report.tests[0]?.testId ?? "";
  }

  async function* chunks(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
    await Promise.resolve();
    yield bytes;
  }

  const add = (testId: string, name: string, bytes: Uint8Array) =>
    addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name,
      stream: chunks(bytes),
      at: NOW,
    });

  it("arrives as a Draft listing the file, which can then be added from its page", async () => {
    const testId = await listeningDraft();
    expect((await testForAdmin(database().db, testId))?.files).toEqual([
      { name: "library.mp3", kind: "audio", present: false },
    ]);
    expect(await add(testId, "library.mp3", AUDIO.mp3)).toEqual({ ok: true });
    const page = await testForAdmin(database().db, testId);
    expect(page?.files).toEqual([{ name: "library.mp3", kind: "audio", present: true }]);
    expect(page?.problems).toEqual([]);
  });

  it("refuses a name the Test does not miss, a file of the wrong kind and an unknown Test", async () => {
    const testId = await listeningDraft();
    expect(await add(testId, "other.mp3", AUDIO.mp3)).toEqual({ ok: false, reason: "not_missing" });
    expect(await add(testId, "library.mp3", await picture())).toEqual({
      ok: false,
      reason: "refused",
      problems: [
        '"library.mp3" is not really a MP3 file (its contents say PNG); an upload refuses it',
      ],
    });
    expect(await add(randomUUID(), "library.mp3", AUDIO.mp3)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await add("'; drop table tests; --", "library.mp3", AUDIO.mp3)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await add(testId, "library.mp3", text("ID3 not really a recording"))).toEqual({
      ok: false,
      reason: "refused",
      problems: ['"library.mp3" was refused: it is damaged, or does not play as a recording'],
    });
    expect(store.keys()).toEqual([]);
  });

  it("stops reading a file the moment it passes its limit", async () => {
    const testId = await listeningDraft();
    let pieces = 0;
    async function* endless(): AsyncGenerator<Uint8Array> {
      for (;;) {
        pieces += 1;
        await Promise.resolve();
        yield new Uint8Array(10_000_000);
      }
    }
    const result = await addMissingFile(database().db, store.storage, {
      admin,
      testId,
      name: "library.mp3",
      stream: endless(),
      at: NOW,
    });
    expect(result).toEqual(expect.objectContaining({ ok: false, reason: "refused" }));
    // The recording limit is 10 MB: the second 10 MB piece passes it, and nothing more is read.
    expect(pieces).toBe(2);
  });
});

describe("import safety (story 214; README section 3)", () => {
  async function nothingKept(): Promise<void> {
    expect((await bankCounts(database().db)).all).toBe(0);
    expect(store.keys()).toEqual([]);
  }

  it.each([
    [
      "a name that climbs out of its folder",
      { name: "t/../../evil.png" },
      "t/../../evil.png: an unsafe path inside the zip; the whole zip is refused",
    ],
    [
      "a name from the root",
      { name: "/etc/evil.png" },
      "/etc/evil.png: an unsafe path inside the zip; the whole zip is refused",
    ],
    [
      "a link",
      { name: "t/chart.png", bytes: text("/etc/passwd"), mode: 0o120777 },
      "t/chart.png: a link inside the zip; the whole zip is refused",
    ],
  ])("refuses the whole zip for %s, as the checker does", async (_name, entry, words) => {
    const zip = hostileZip([{ name: "t/test.json", bytes: example(READING)["test.json"] }, entry]);
    const report = await importZip(zip);
    expect(report.refusedWhole).toBe(words);
    expect(checkZip(zip).output).toContain(words);
    await nothingKept();
  });

  it("refuses a zip of more than 300 files before reading any", async () => {
    const zip = hostileZip(
      Array.from({ length: 301 }, (_, index) => ({ name: `t/${String(index)}.png` })),
    );
    expect((await importZip(zip)).refusedWhole).toBe(
      "the zip holds 301 files, more than 300; the whole zip is refused",
    );
    expect(checkZip(zip).output).toContain("more than 300; the whole zip is refused");
  });

  it("refuses a zip that says it unpacks past 10 MB", async () => {
    const zip = hostileZip([
      { name: "t/a.mp3", claimedSize: 300_000_000 },
      { name: "t/b.mp3", claimedSize: 300_000_000 },
    ]);
    expect((await importZip(zip)).refusedWhole).toBe(
      "the zip would unpack to more than 10 MB; the whole zip is refused",
    );
  });

  it("stops a bomb that grows past 10 MB while unpacking, whatever it claims, keeping nothing", async () => {
    const zeros = new Uint8Array(46_000_000);
    const bomb = Array.from({ length: 11 }, (_, index) => ({
      name: `t/part-${String(index)}.mp3`,
      bytes: zeros,
      deflate: true,
      claimedSize: 10,
    }));
    const zip = hostileZip([
      { name: "t/test.json", bytes: example(READING)["test.json"] },
      ...bomb,
    ]);
    expect(zip.byteLength).toBeLessThan(1_000_000);
    expect((await importZip(zip)).refusedWhole).toBe(
      "the zip would unpack to more than 10 MB; the whole zip is refused",
    );
    await nothingKept();
    // It really unpacks past 10 MB: a few seconds alone, far longer beside the whole suite.
  }, 60_000);

  it("refuses a zip larger than 10 MB", async () => {
    const report = await importZip(new Uint8Array(200_000_001));
    expect(report.refusedWhole).toBe("the zip is larger than 10 MB; the whole zip is refused");
  });

  it("refuses what is not a zip", async () => {
    expect((await importZip(text("<html>not a zip</html>"))).refusedWhole).toBe(
      "this is not a readable zip file",
    );
  });

  it("refuses and reports files of other kinds and hidden files, and imports the Test", async () => {
    const zip = zipFiles([
      ...folderZip("t", example(READING)),
      { name: "t/notes.docx", bytes: text("PK") },
      { name: "t/source.pdf", bytes: text("%PDF-1.4") },
      { name: "t/page.html", bytes: text("<script>alert(1)</script>") },
      { name: "t/chart.svg", bytes: text("<svg onload=alert(1)>") },
      { name: "t/run.sh", bytes: text("rm -rf /") },
      { name: "t/.DS_Store", bytes: text("x") },
      { name: "__MACOSX/t/._test.json", bytes: text("x") },
    ]);
    const report = await importZip(zip);
    expect(report.fileProblems).toEqual([
      "t/notes.docx: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused",
      "t/source.pdf: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused",
      "t/page.html: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused",
      "t/chart.svg: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused",
      "t/run.sh: not an allowed file (only test.json, PNG, JPG, WebP, MP3 and M4A); it is refused",
      "t/.DS_Store: a hidden file; it is refused",
      "__MACOSX/t/._test.json: a hidden file; it is refused",
    ]);
    expect(report.tests.map((test) => test.outcome)).toEqual(["accepted"]);
  });

  it("checks each file by its contents, not its name, keeping nothing of a refused Test", async () => {
    const files = {
      ...example(WRITING),
      "internet-access-chart.png": text("<script>not a picture</script>"),
    };
    const zip = zipFiles(folderZip("w", files));
    const report = await importZip(zip);
    expect(report.tests[0]?.problems).toEqual([
      '"internet-access-chart.png" is not really a PNG file (its contents say something else); an upload refuses it',
    ]);
    expect(checkZip(zip).problems).toEqual(report.tests[0]?.problems);
    await nothingKept();
  });

  it("refuses a picture over 2 MB, a bomb claiming to be small, reading no further", async () => {
    const zip = hostileZip([
      ...folderZip("w", { "test.json": example(WRITING)["test.json"] ?? text("") }),
      {
        name: "w/internet-access-chart.png",
        bytes: new Uint8Array(20_000_000),
        deflate: true,
        claimedSize: 100,
      },
    ]);
    const report = await importZip(zip);
    expect(report.tests[0]?.problems).toContain('"internet-access-chart.png" is larger than 2 MB');
    await nothingKept();
  });

  it("refuses a file name with capitals or spaces", async () => {
    const report = await importZip(
      zipFiles([
        ...folderZip("r", example(READING)),
        { name: "r/My Chart.png", bytes: await picture() },
      ]),
    );
    expect(report.tests[0]?.problems).toEqual([
      '"My Chart.png": file names use small letters, digits, hyphens and dots only, no spaces',
    ]);
  });

  it("keeps text shaped like HTML, CSS or SQL as plain text, exactly as written (ticket 44)", async () => {
    const shaped = "<img src=x onerror=alert(1)> '; DROP TABLE tests; -- </style>";
    const json = { ...testJsonOf(READING), title: shaped.slice(0, 60) };
    const bytes = new TextEncoder().encode(JSON.stringify(json));
    const report = await importZip(
      zipFiles(folderZip("t", { ...example(READING), "test.json": bytes })),
    );
    const testId = report.tests[0]?.testId ?? "";
    expect(report.tests.map((test) => test.outcome)).toEqual(["accepted"]);
    expect((await testForAdmin(database().db, testId))?.title).toBe(shaped.slice(0, 60));
    expect((await bankCounts(database().db)).all).toBe(1);
  });

  it("re-encodes a picture, dropping what is hidden in it", async () => {
    const hidden = new Uint8Array(
      await sharp(await picture())
        .withExif({ IFD0: { ImageDescription: "secret-words" } })
        .png()
        .toBuffer(),
    );
    const withScript = new Uint8Array([...hidden, ...text("<script>alert(1)</script>")]);
    await importZip(
      zipFiles(folderZip("w", { ...example(WRITING), "internet-access-chart.png": withScript })),
    );
    const [key] = store.keys();
    const kept = Buffer.from(store.bytesOf(key ?? "") ?? new Uint8Array());
    expect(kept.includes("secret-words")).toBe(false);
    expect(kept.includes("<script>")).toBe(false);
  });

  it("keeps nothing of a Test whose second file is refused after the first was kept", async () => {
    const files = {
      "test.json": text(
        JSON.stringify({
          ...testJsonOf(WRITING),
          writing: {
            tasks: [
              {
                task: 1,
                text: "Describe the chart.",
                image: "a-chart.png",
                minWords: 150,
                modelAnswer: "word ".repeat(160),
              },
              {
                task: 2,
                text: "Discuss.",
                image: "b-chart.png",
                minWords: 250,
                modelAnswer: "word ".repeat(260),
              },
            ],
          },
        }),
      ),
      "a-chart.png": await picture(),
      "b-chart.png": new Uint8Array([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a,
        ...text("damaged"),
      ]),
    };
    const report = await importZip(zipFiles(folderZip("w", files)));
    expect(report.tests[0]?.problems).toEqual([
      '"b-chart.png" was refused: its contents are not a picture or recording Solvix accepts',
    ]);
    await nothingKept();
  });

  it("records every import: who, when, and what was accepted or refused", async () => {
    const later = new Date(NOW.getTime() + 60_000);
    await importZip(zipFiles(folderZip("r", example(READING))), "my-tests.zip");
    await importTests(database().db, store.storage, {
      admin,
      zip: text("not a zip"),
      sourceName: "broken.zip",
      checkVideo: playingVideos,
      at: later,
    });
    const records = await recentImports(database().db);
    expect(
      records.map((item) => [item.sourceName, item.accepted, item.drafts, item.refused]),
    ).toEqual([
      ["broken.zip", 0, 0, 1],
      ["my-tests.zip", 1, 0, 0],
    ]);
    expect(records.map((item) => item.importedAt)).toEqual([later, NOW]);
    expect(records.every((item) => item.importedBy === admin.userId)).toBe(true);
  });

  it("refuses anyone but an Admin at the store", async () => {
    const student: Uploader = { userId: randomUUID(), role: "student" };
    const report = await importTests(database().db, store.storage, {
      admin: student,
      zip: zipFiles(folderZip("w", example(WRITING))),
      sourceName: "x.zip",
      checkVideo: playingVideos,
      at: NOW,
    });
    expect(report.tests[0]?.outcome).toBe("refused");
    await nothingKept();
  });
});

describe("the Question Bank list (stories 209 and 210)", () => {
  beforeEach(async () => {
    const zip = zipFiles([
      ...folderZip("a", example(READING)),
      ...folderZip("b", example(WRITING)),
      ...folderZip("c", example("speaking-module-hometown-and-travel")),
    ]);
    await importZip(zip);
  });

  it("shows each Test with its Module, Test Kind, state and size", async () => {
    const rows = await listTests(database().db, {});
    expect(rows.map((row) => [row.title, row.module, row.kind, row.state, row.size])).toEqual(
      expect.arrayContaining([
        ["Rooftop gardens", "reading", "express", "draft", "5 questions"],
        ["Academic Writing 1", "writing", "module", "draft", "2 tasks"],
      ]),
    );
  });

  it("filters by Module, Test Kind and state", async () => {
    const db = database().db;
    expect((await listTests(db, { module: "writing" })).map((row) => row.module)).toEqual([
      "writing",
    ]);
    expect((await listTests(db, { kind: "express" })).map((row) => row.title)).toEqual([
      "Rooftop gardens",
    ]);
    expect(await listTests(db, { state: "published" })).toEqual([]);
    expect(await bankCounts(db)).toEqual({ all: 3, published: 0 });
  });

  it("reads one page at a time, newest first, with the page and the total; past the end is the last", async () => {
    const db = database().db;
    const all = (await listTests(db, {})).map((row) => row.id);
    const first = await bankPage(db, {}, 2);
    expect(first).toMatchObject({ page: 1, pages: 2, total: 3 });
    expect(first.rows.map((row) => row.id)).toEqual(all.slice(0, 2));
    const last = await bankPage(db, { page: 9 }, 2);
    expect(last).toMatchObject({ page: 2, pages: 2, total: 3 });
    expect(last.rows.map((row) => row.id)).toEqual(all.slice(2));
    expect(await bankPage(db, { state: "published" }, 2)).toEqual({
      rows: [],
      page: 1,
      pages: 1,
      total: 0,
    });
  });

  it("says why a Test of a later Release cannot be published yet", async () => {
    const [speaking] = await listTests(database().db, { module: "speaking" });
    expect(speaking?.problems).toContain(
      "it uses Speaking (Release 2), which Solvix can publish from that Release",
    );
    const page = await testForAdmin(database().db, speaking?.id ?? "");
    expect(page?.laterRelease).toEqual(["Speaking (Release 2)"]);
  });

  it("finds no Test for an unknown or malformed id", async () => {
    expect(await testForAdmin(database().db, randomUUID())).toBeNull();
    expect(await testForAdmin(database().db, "<script>")).toBeNull();
  });
});
