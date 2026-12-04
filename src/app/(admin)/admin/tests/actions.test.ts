import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { zipFiles } from "@/lib/zip";
import { listZip } from "@/lib/zip/server";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { formatFolders } from "@tests/support/format-checker";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { importTests, listTests, startVersion, testForAdmin } from "@/modules/question-bank";

import { GET as download } from "../../../api/admin/tests/[id]/download/route";
import { copyTestAction, deleteTestAction, hideTestAction, publishTestAction } from "./actions";
import { playingVideos } from "@tests/support/videos";

// Ticket 18: the Question Bank's actions and the download address (stories 226 to 231). Only an
// Admin may use them; a Student and a visitor get "not found"; another origin is refused; input
// is checked on the server; publishing queues the new Tests email once; the log holds the Test's
// id and the outcome, never its content.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
}));
const mail = vi.hoisted((): { queued: string[] } => ({ queued: [] }));
vi.mock("../../../_server/question-bank", () => ({
  queueNewTestsMail: (correlationId: string) => {
    mail.queued.push(correlationId);
    return Promise.resolve();
  },
}));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const store = vi.hoisted((): { current: FakeStorage | null } => ({ current: null }));
vi.mock("@/modules/files", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/files")>();
  return { ...real, fileStorage: () => store.current?.storage ?? real.fileStorage() };
});

const ORIGIN = "http://localhost:3000";
const NOT_FOUND = { ok: true, data: { problem: "not-found" } };
const EXAMPLES = formatFolders("examples");
const READING = "reading-express-rooftop-gardens";

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  const email = `${randomUUID()}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Asha', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Asha", email, role, confirmed: true };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

async function imported(name = READING): Promise<string> {
  const files = EXAMPLES.find((folder) => folder.name === name)?.files ?? {};
  const zip = zipFiles(
    Object.entries(files).map(([file, bytes]) => ({ name: `${name}/${file}`, bytes })),
  );
  const admin = { userId: request.user?.id ?? "", role: "admin" as const };
  const report = await importTests(database().db, store.current?.storage ?? fakeStorage().storage, {
    admin,
    zip,
    sourceName: "a.zip",
    checkVideo: playingVideos,
    at: new Date(),
  });
  return report.tests[0]?.testId ?? "";
}

const asked = (testId: string) => form({ testId });

function get(testId: string): Promise<Response> {
  const path = `/api/admin/tests/${testId}/download`;
  return download(new Request(`${ORIGIN}${path}`), { params: Promise.resolve({ id: testId }) });
}

beforeEach(async () => {
  await database().db.execute(sql`truncate tests, files, notifications, users cascade`);
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("admin");
  store.current = fakeStorage();
  mail.queued.length = 0;
});

describe("an Admin managing a Test", () => {
  it("publishes it once, queuing the new Tests email once, then hides it", async () => {
    const testId = await imported();
    expect(await publishTestAction(null, asked(testId))).toEqual({
      ok: true,
      data: { ok: true, announced: true },
    });
    expect(mail.queued).toHaveLength(1);
    expect(await hideTestAction(null, asked(testId))).toEqual({ ok: true, data: { ok: true } });
    expect(await publishTestAction(null, asked(testId))).toEqual({
      ok: true,
      data: { ok: true, announced: false },
    });
    expect(mail.queued).toHaveLength(1);
    const log = captured.text();
    expect(log).toContain("test published");
    expect(log).toContain(testId);
    expect(log).toContain("correlation_id");
    expect(log).not.toContain("Rooftop");
  });

  it("is told every reason a Test cannot be published", async () => {
    const testId = await imported("listening-express-joining-the-library");
    expect(await publishTestAction(null, asked(testId))).toMatchObject({
      ok: true,
      data: { ok: false, reason: "incomplete", problems: [expect.any(String)] },
    });
    expect(mail.queued).toHaveLength(0);
  });

  it("copies it, deletes the copy, and cannot delete one that was taken", async () => {
    const testId = await imported();
    const copied = await copyTestAction(null, asked(testId));
    const copyId = copied?.ok === true && "testId" in copied.data ? copied.data.testId : "";
    expect((await testForAdmin(database().db, copyId))?.state).toBe("draft");
    expect(await deleteTestAction(null, asked(copyId))).toEqual({ ok: true, data: { ok: true } });
    await publishTestAction(null, asked(testId));
    await startVersion(database().db, testId);
    expect(await deleteTestAction(null, asked(testId))).toEqual({
      ok: true,
      data: { ok: false, reason: "taken", timesTaken: 1 },
    });
  });
});

describe("downloading a Test (story 230)", () => {
  it("gives an Admin the folder as a zip, never cached", async () => {
    const testId = await imported();
    const response = await get(testId);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="rooftop-gardens.zip"',
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const listing = listZip(new Uint8Array(await response.arrayBuffer()), {
      maxFiles: 10,
      maxUnpacked: 10_000_000,
    });
    expect(listing.ok ? listing.entries.map((entry) => entry.name) : []).toEqual([
      "rooftop-gardens/test.json",
    ]);
  });

  it("answers not found for an unknown Test and refuses an id that is not one", async () => {
    expect((await get(randomUUID())).status).toBe(404);
    expect((await get("1 OR 1=1")).status).toBe(400);
  });
});

describe("who may manage the Question Bank (story 178)", () => {
  it.each([
    ["a visitor", null],
    ["a Student", "student"],
  ] as const)("refuses %s with not found, changing and sending nothing", async (_who, role) => {
    const testId = await imported();
    request.user = role === null ? null : await aUser(role);
    for (const action of [publishTestAction, hideTestAction, copyTestAction, deleteTestAction])
      expect(await action(null, asked(testId))).toEqual(NOT_FOUND);
    expect((await get(testId)).status).toBe(404);
    const rows = await listTests(database().db, {});
    expect(rows.map((row) => row.state)).toEqual(["draft"]);
    expect(mail.queued).toHaveLength(0);
  });

  it("refuses every change from another origin", async () => {
    const testId = await imported();
    request.headers = new Headers({ origin: "https://evil.example" });
    for (const action of [publishTestAction, hideTestAction, copyTestAction, deleteTestAction])
      expect(await action(null, asked(testId))).toMatchObject({ ok: false });
    expect((await testForAdmin(database().db, testId))?.state).toBe("draft");
  });
});

describe("refused input", () => {
  const cases: readonly (readonly [string, Record<string, string>])[] = [
    ["a missing id", {}],
    ["an unknown field", { testId: randomUUID(), state: "published" }],
    ["an over-long id", { testId: "a".repeat(5000) }],
    ...HOSTILE_STRINGS.map((text) => [`the id ${text}`, { testId: text }] as const),
  ];

  it.each(cases)("refuses %s, changing nothing", async (_case, values) => {
    const testId = await imported();
    for (const action of [publishTestAction, hideTestAction, copyTestAction, deleteTestAction])
      expect(await action(null, form(values))).toMatchObject({ ok: false });
    expect(await listTests(database().db, {})).toEqual([
      expect.objectContaining({ id: testId, state: "draft" }),
    ]);
  });

  it("answers an unknown Test's actions plainly, without a change", async () => {
    const id = randomUUID();
    expect(await publishTestAction(null, asked(id))).toEqual({
      ok: true,
      data: { ok: false, reason: "not_found" },
    });
    expect(await copyTestAction(null, asked(id))).toEqual({
      ok: true,
      data: { ok: false, reason: "not_found" },
    });
  });
});
