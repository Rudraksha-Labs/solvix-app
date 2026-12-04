import { randomUUID } from "node:crypto";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import type { AccountUser } from "@/modules/accounts";
import { createTest } from "@/modules/question-bank";

import { POST as addFormFile } from "./[id]/form-files/route";

// Ticket 29 (stories 219 and 221): a file chosen in the entry form. Only an Admin may send one;
// anyone else gets "not found" before anything is read; another origin and a name that is a path
// are refused; the file is checked by its content; the log holds the Test's id, never a name.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { user: AccountUser | null } => ({ user: null }));
vi.mock("../../../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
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
const ADMIN: AccountUser = {
  id: randomUUID(),
  name: "Asha Admin",
  email: "asha@solvix.test",
  role: "admin",
  confirmed: true,
};
const STUDENT: AccountUser = { ...ADMIN, id: randomUUID(), role: "student" };

function send(id: string, name: string, body: Uint8Array, origin = ORIGIN): Promise<Response> {
  return addFormFile(
    new Request(
      `${ORIGIN}/api/admin/uploads/tests/${id}/form-files?name=${encodeURIComponent(name)}`,
      { method: "POST", headers: { origin, "content-type": "audio/mpeg" }, body: body.slice() },
    ),
    { params: Promise.resolve({ id }) },
  );
}

function aTest(module: "reading" | "listening"): Promise<string> {
  return createTest(database().db, { adminId: ADMIN.id, module, kind: "express", at: new Date() });
}

beforeEach(() => {
  request.user = ADMIN;
  store.current = fakeStorage();
});

describe("POST /api/admin/uploads/tests/[id]/form-files", () => {
  it("keeps a Listening part's recording and answers a short-lived address to play it", async () => {
    const id = await aTest("listening");
    const response = await send(id, "part-1-audio.mp3", AUDIO.mp3);
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(body).toMatchObject({ added: true, name: "part-1-audio.mp3" });
    expect(typeof (body instanceof Object && "url" in body ? body.url : null)).toBe("string");
    const log = captured.text();
    expect(log).toContain("test form file added");
    expect(log).toContain(id);
    expect(log).not.toContain("part-1-audio");
  });

  it("says why a file is refused by its content, and refuses a file for a Reading Test", async () => {
    const id = await aTest("listening");
    const wrong = await send(
      id,
      "part-1-audio.mp3",
      new TextEncoder().encode("<script>x</script>"),
    );
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({ added: false, problems: [expect.any(String)] });
    const reading = await aTest("reading");
    expect((await send(reading, "part-1-audio.mp3", AUDIO.mp3)).status).toBe(400);
  });

  it.each([
    ["a visitor", null],
    ["a Student", STUDENT],
  ])("answers %s with not found", async (_who, user) => {
    const id = await aTest("listening");
    request.user = user;
    expect((await send(id, "part-1-audio.mp3", AUDIO.mp3)).status).toBe(404);
  });

  it("refuses another origin, an unknown Test, a name that is a path, and an id that is not one", async () => {
    const id = await aTest("listening");
    expect((await send(id, "part-1-audio.mp3", AUDIO.mp3, "https://evil.example")).status).toBe(
      403,
    );
    expect((await send(randomUUID(), "part-1-audio.mp3", AUDIO.mp3)).status).toBe(404);
    expect((await send(id, "../../etc/passwd", AUDIO.mp3)).status).toBe(400);
    expect((await send("not-an-id", "part-1-audio.mp3", AUDIO.mp3)).status).toBe(400);
  });
});
