import { randomUUID } from "node:crypto";

import { zipFiles } from "@/lib/zip";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { AUDIO } from "@tests/support/file-fixtures";
import { formatFolders } from "@tests/support/format-checker";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { listTests, testForAdmin } from "@/modules/question-bank";

import { GET as download } from "../../test-format/[name]/route";
import { POST as addFile } from "./[id]/files/route";
import { POST as importRoute } from "./route";

// Ticket 17: the import, add-a-file and download addresses. Only an Admin may use them; anyone
// else gets "not found" before anything is read; another origin is refused; input is checked;
// the log holds counts and ids, never a name or a file's content.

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

const youtube = vi.hoisted((): { asked: string[] } => ({ asked: [] }));
vi.mock("@/modules/question-bank", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/question-bank")>();
  const check: typeof real.videoCheck = () => (id) => {
    youtube.asked.push(id);
    return Promise.resolve({ state: "broken", problem: "the YouTube video is private or removed" });
  };
  return { ...real, videoCheck: check };
});

const ORIGIN = "http://localhost:3000";
const ADMIN: AccountUser = {
  id: randomUUID(),
  name: "Asha Admin",
  email: "asha@solvix.test",
  role: "admin",
  confirmed: true,
};
const STUDENT: AccountUser = {
  id: randomUUID(),
  name: "Sita",
  email: "sita@example.com",
  role: "student",
  confirmed: true,
};
const EXAMPLES = formatFolders("examples");
const NO_PARAMS = { params: Promise.resolve({}) };

function folderZip(name: string): Uint8Array {
  const files = EXAMPLES.find((folder) => folder.name === name)?.files ?? {};
  return zipFiles(
    Object.entries(files).map(([file, bytes]) => ({ name: `${name}/${file}`, bytes })),
  );
}

function upload(path: string, body: Uint8Array, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/zip", ...headers },
    body: body.slice(),
  });
}

beforeEach(() => {
  request.user = ADMIN;
  store.current = fakeStorage();
});

describe("POST /api/admin/uploads/tests (stories 211 to 214)", () => {
  const zip = folderZip("listening-express-joining-the-library");
  const send = (body = zip, name = "tests.zip", headers: Record<string, string> = {}) =>
    importRoute(
      upload(`/api/admin/uploads/tests?name=${encodeURIComponent(name)}`, body, headers),
      NO_PARAMS,
    );

  it("imports for an Admin and answers with the report", async () => {
    const response = await send();
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(body).toMatchObject({
      report: { refusedWhole: null, tests: [{ outcome: "draft", title: "Joining the library" }] },
    });
  });

  it("checks a Listening Test's YouTube videos with YouTube (ticket 26)", async () => {
    const parsed: unknown = JSON.parse(
      new TextDecoder().decode(
        EXAMPLES.find((folder) => folder.name === "listening-express-joining-the-library")?.files[
          "test.json"
        ],
      ),
    );
    const json = JSON.stringify(parsed).replace(
      '{"audio":"library.mp3"}',
      '{"youtube":"abcdefghijk"}',
    );
    youtube.asked.length = 0;
    const response = await send(
      zipFiles([{ name: "l/test.json", bytes: new TextEncoder().encode(json) }]),
    );
    const body: unknown = await response.json();
    expect(youtube.asked).toEqual(["abcdefghijk"]);
    expect(body).toMatchObject({
      report: {
        tests: [
          { outcome: "draft", reasons: ["The recording: the YouTube video is private or removed"] },
        ],
      },
    });
  });

  it.each([
    ["a visitor", null],
    ["a Student", STUDENT],
  ])("answers %s with not found and imports nothing", async (_who, user) => {
    const before = (await listTests(database().db, {})).length;
    request.user = user;
    expect((await send()).status).toBe(404);
    expect(await listTests(database().db, {})).toHaveLength(before);
  });

  it("refuses a change from another origin", async () => {
    expect((await send(zip, "x.zip", { origin: "https://evil.example" })).status).toBe(403);
  });

  it("refuses a body that is not a zip upload, unknown and missing fields", async () => {
    expect((await send(zip, "x.zip", { "content-type": "text/html" })).status).toBe(400);
    const extra = await importRoute(
      upload("/api/admin/uploads/tests?name=x.zip&admin=1", zip),
      NO_PARAMS,
    );
    expect(extra.status).toBe(400);
    expect((await importRoute(upload("/api/admin/uploads/tests", zip), NO_PARAMS)).status).toBe(
      400,
    );
    expect((await send(zip, "x".repeat(201))).status).toBe(400);
  });

  it("refuses a body that says it is larger than 200 MB before reading it", async () => {
    expect((await send(zip, "x.zip", { "content-length": "200000001" })).status).toBe(413);
  });

  it.each(HOSTILE_STRINGS)(
    "keeps the chosen name %s as a label only, never in the log",
    async (name) => {
      const response = await send(zip, name);
      expect(response.status).toBe(200);
      expect(captured.text()).not.toContain(name);
    },
  );

  it("logs what was imported with the correlation id, and no names or answers", async () => {
    await send(zip, "my-secret-file.zip");
    const line = captured.lines().find((item) => item["message"] === "tests imported");
    expect(line).toMatchObject({ tests: 1, refused: 0, refusedWhole: false });
    expect(typeof line?.["correlation_id"]).toBe("string");
    expect(captured.text()).not.toContain("my-secret-file");
    expect(captured.text()).not.toContain("Joining the library");
    expect(captured.text()).not.toContain("college card");
  });
});

describe("POST /api/admin/uploads/tests/[id]/files (story 213)", () => {
  async function draftId(): Promise<string> {
    const json = EXAMPLES.find((folder) => folder.name === "listening-express-joining-the-library")
      ?.files["test.json"];
    const response = await importRoute(
      upload(
        "/api/admin/uploads/tests?name=t.zip",
        zipFiles([{ name: "l/test.json", bytes: json ?? new Uint8Array() }]),
      ),
      NO_PARAMS,
    );
    const body: unknown = await response.json();
    const found = /"testId":"([0-9a-f-]{36})"/.exec(JSON.stringify(body));
    return found?.[1] ?? "";
  }

  const add = (id: string, name: string, body: Uint8Array, type = "audio/mpeg") =>
    addFile(
      upload(`/api/admin/uploads/tests/${id}/files?name=${encodeURIComponent(name)}`, body, {
        "content-type": type,
      }),
      {
        params: Promise.resolve({ id }),
      },
    );

  it("adds the missing recording for an Admin", async () => {
    const id = await draftId();
    const response = await add(id, "library.mp3", AUDIO.mp3);
    expect(await response.json()).toEqual({ added: true });
    expect((await testForAdmin(database().db, id))?.problems).toEqual([]);
  });

  it("says why a file is refused, and refuses a name the Test does not miss", async () => {
    const id = await draftId();
    const wrong = await add(id, "library.mp3", new TextEncoder().encode("<script>x</script>"));
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({
      added: false,
      problems: [expect.stringContaining("is not really a MP3 file")],
    });
    expect((await add(id, "other.mp3", AUDIO.mp3)).status).toBe(400);
  });

  it.each([
    ["a visitor", null],
    ["a Student", STUDENT],
  ])("answers %s with not found", async (_who, user) => {
    const id = await draftId();
    request.user = user;
    expect((await add(id, "library.mp3", AUDIO.mp3)).status).toBe(404);
  });

  it("answers not found for an unknown Test, and refuses names that are paths", async () => {
    expect((await add(randomUUID(), "library.mp3", AUDIO.mp3)).status).toBe(404);
    const id = await draftId();
    expect((await add(id, "../../etc/passwd", AUDIO.mp3)).status).toBe(400);
    expect((await add("not-an-id", "library.mp3", AUDIO.mp3)).status).toBe(400);
  });
});

describe("GET /api/admin/test-format/[name] (story 232)", () => {
  const get = (name: string) =>
    download(new Request(`${ORIGIN}/api/admin/test-format/${name}`), {
      params: Promise.resolve({ name }),
    });

  it("gives an Admin the whole folder and each example as a zip", async () => {
    const whole = await get("solvix-test-format");
    expect(whole.headers.get("content-type")).toBe("application/zip");
    expect(whole.headers.get("content-disposition")).toBe(
      'attachment; filename="solvix-test-format.zip"',
    );
    expect((await get("reading-express-rooftop-gardens")).status).toBe(200);
  });

  it("answers not found for an unknown download, a visitor and a Student", async () => {
    expect((await get("secrets")).status).toBe(404);
    request.user = null;
    expect((await get("solvix-test-format")).status).toBe(404);
    request.user = STUDENT;
    expect((await get("solvix-test-format")).status).toBe(404);
  });
});
