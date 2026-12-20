import { randomUUID } from "node:crypto";

import sharp from "sharp";
import { z } from "zod";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import type { AccountUser } from "@/modules/accounts";
import { fileFacts } from "@/modules/files";

import { POST } from "./route";

// Payment Methods work, ticket 02 (stories 5 and 8): an Admin uploads a payment picture. Only an
// Admin may; anyone else gets "not found" before anything is read; another origin is refused;
// the picture is checked by its content and size, re-encoded and kept unattached until Settings
// are saved; the answer has its id and a short-lived address for the preview; the log holds no
// picture.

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
const PATH = "/api/admin/uploads/payment-pictures";
const NO_PARAMS = { params: Promise.resolve({}) };
const MB = 1024 * 1024;
const ADMIN: AccountUser = {
  id: randomUUID(),
  name: "Asha Admin",
  email: "asha@solvix.test",
  role: "admin",
  confirmed: true,
};
const STUDENT: AccountUser = { ...ADMIN, id: randomUUID(), name: "Sita", role: "student" };

async function picture(format: "png" | "jpeg" | "webp" = "png"): Promise<Uint8Array> {
  const base = sharp({ create: { width: 30, height: 40, channels: 3, background: "#ffffff" } });
  return new Uint8Array(await base.toFormat(format).toBuffer());
}

function send(body: Uint8Array, headers: Record<string, string> = {}): Promise<Response> {
  return POST(
    new Request(`${ORIGIN}${PATH}`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "image/png", ...headers },
      body: body.slice(),
    }),
    NO_PARAMS,
  );
}

const answer = z.strictObject({ kept: z.literal(true), fileId: z.uuid(), previewUrl: z.string() });

beforeEach(() => {
  request.user = ADMIN;
  store.current = fakeStorage();
});

describe("POST /api/admin/uploads/payment-pictures", () => {
  it.each(["png", "jpeg", "webp"] as const)(
    "keeps a %s picture for an Admin, unattached, with an address for the preview",
    async (format) => {
      const response = await send(await picture(format), { "content-type": `image/${format}` });
      expect(response.status).toBe(200);
      const body = answer.parse(await response.json());
      expect(body.previewUrl).not.toBe("");
      expect(await fileFacts(database().db, body.fileId)).toMatchObject({
        kind: "image",
        format,
        attached: false,
        uploadedBy: ADMIN.id,
      });
    },
  );

  it.each([
    ["a visitor", null],
    ["a Student", STUDENT],
  ])("answers %s with not found and keeps nothing", async (_who, user) => {
    request.user = user;
    const before = store.current?.keys().length;
    expect((await send(await picture())).status).toBe(404);
    expect(store.current?.keys()).toHaveLength(before ?? 0);
  });

  it("refuses a change from another origin", async () => {
    expect((await send(await picture(), { origin: "https://evil.example" })).status).toBe(403);
  });

  it("refuses a file that is not a picture, with the reason", async () => {
    const page = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const response = await send(page);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      kept: false,
      problem: "Upload a picture: PNG, JPG or WebP.",
    });
    expect((await send(page, { "content-type": "text/html" })).status).toBe(400);
  });

  it("refuses a picture that says it is over 2 MB before reading it", async () => {
    const response = await send(await picture(), { "content-length": String(2 * MB + 1) });
    expect(response.status).toBe(413);
  });

  it("refuses unknown fields in the address", async () => {
    const response = await POST(
      new Request(`${ORIGIN}${PATH}?attached=1`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "image/png" },
        body: (await picture()).slice(),
      }),
      NO_PARAMS,
    );
    expect(response.status).toBe(400);
  });

  it("logs the upload with no picture and no address", async () => {
    const response = await send(await picture());
    const body = answer.parse(await response.json());
    expect(captured.text()).toContain("payment picture uploaded");
    expect(captured.text()).not.toContain(body.previewUrl);
  });
});
