import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { changeSetting, readSetting } from "@/modules/settings";
import { recordPremiumPeriod, studentRequests } from "@/modules/premium";

import { GET as openProof } from "../../api/premium-requests/[id]/proof/route";
import { POST as uploadProof } from "../../api/uploads/proofs/route";
import { cancelMyPremiumRequest, sendMyPremiumRequest } from "./actions";

// Ticket 37: the proof's upload address, the request's actions and the proof's read address.
// Only a logged-in Student may upload and send, and only their own request is touched; another
// origin is refused; the kind and the amount are decided on the server from Settings; the proof
// is read back only by its Student or an Admin; Admins are emailed; nothing private is logged.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../_server/accounts", () => ({
  currentUser: () => Promise.resolve(request.user),
  appQueue: () => Promise.resolve({}),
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
const mailbox = vi.hoisted((): { sent: { to: string; message: unknown }[] } => ({ sent: [] }));
vi.mock("@/modules/mail", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/mail")>();
  const fake: typeof real.sendMail = (_deps, mail) => {
    mailbox.sent.push({ to: mail.to, message: mail.message });
    return Promise.resolve({ state: "queued", mailId: randomUUID() });
  };
  return { ...real, sendMail: fake };
});

const ORIGIN = "http://localhost:3000";
const ADMIN_ID = randomUUID();
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const NO_PARAMS = { params: Promise.resolve({}) };
let counter = 0;

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  counter += 1;
  const email = `premium${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES ('Sita Gurung', ${email}, ${role}, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Sita Gurung", email, role, confirmed: true };
}

function upload(body: Uint8Array, headers: Record<string, string> = {}): Promise<Response> {
  return uploadProof(
    new Request(`${ORIGIN}/api/uploads/proofs`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/pdf", ...headers },
      body: body.slice(),
    }),
    NO_PARAMS,
  );
}

async function proofId(): Promise<string> {
  const response = await upload(PDF);
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null || !("proofId" in body)) throw new Error("no id");
  return String(body.proofId);
}

function open(requestId: string): Promise<Response> {
  return openProof(new Request(`${ORIGIN}/api/premium-requests/${requestId}/proof`), {
    params: Promise.resolve({ id: requestId }),
  });
}

beforeAll(async () => {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, rank) => ({ ...tier, price: [null, 1500, 2500][rank] ?? null }));
  await changeSetting(db, { key: "tiers", value, admin: { id: ADMIN_ID, name: "Admin" } });
  await aUser("admin");
});

beforeEach(async () => {
  store.current = fakeStorage();
  mailbox.sent = [];
  request.headers = new Headers({ origin: ORIGIN });
  request.user = await aUser("student");
});

describe("uploading a proof of payment (story 155)", () => {
  it("keeps a PDF for the logged-in Student and answers its id", async () => {
    const response = await upload(PDF);
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(body).toMatchObject({ kept: true });
    expect(typeof (await proofId())).toBe("string");
  });

  it("refuses what is not a picture or PDF, by its content, with what to do", async () => {
    const response = await upload(new TextEncoder().encode("<html><script>x</script></html>"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      kept: false,
      problem: "Attach a picture (PNG, JPG or WebP) or a PDF of your payment.",
    });
  });

  it("slows a Student down after ten proofs in an hour, before reading the file (ticket 44)", async () => {
    const from = { "cf-connecting-ip": "198.51.100.44" };
    for (let sent = 0; sent < 10; sent += 1) expect((await upload(PDF, from)).status).toBe(200);
    const refused = await upload(PDF, from);
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: { code: "rate_limited" } });
  });

  it("refuses a file over 5 MB and a type it does not take", async () => {
    expect((await upload(new Uint8Array(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(PDF, { "content-type": "text/html" })).status).toBe(400);
  });

  it("answers not found to a visitor and to an Admin", async () => {
    request.user = null;
    expect((await upload(PDF)).status).toBe(404);
    request.user = await aUser("admin");
    expect((await upload(PDF)).status).toBe(404);
  });

  it("refuses another origin", async () => {
    expect((await upload(PDF, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("never logs the proof's bytes", async () => {
    await upload(PDF);
    expect(captured.text()).not.toContain("%PDF");
  });
});

describe("sending a Premium Request (stories 151 and 155 to 157)", () => {
  it("sends a request with the kind and amount the server decides, and emails the Admins", async () => {
    const sent = await sendMyPremiumRequest({ choice: "2", proofId: await proofId(), note: "" });
    expect(sent).toMatchObject({ ok: true, data: { ok: true } });
    const [stored] = await studentRequests(database().db, request.user?.id ?? "");
    expect(stored).toMatchObject({ kind: "new", tierRank: 2, amount: 2500, state: "waiting" });
    expect(mailbox.sent).toContainEqual(
      expect.objectContaining({
        message: { template: "premium-request", data: { kind: "new", tier: "Max", amount: 2500 } },
      }),
    );
  });

  it("refuses an amount or kind sent by the browser, storing nothing", async () => {
    const entry = { choice: "2", proofId: await proofId(), note: "" };
    for (const extra of [{ amount: 1 }, { kind: "upgrade" }]) {
      const sent = await sendMyPremiumRequest({ ...entry, ...extra });
      expect(sent).toMatchObject({ ok: false, error: { code: "unknown_fields" } });
    }
    expect(await studentRequests(database().db, request.user?.id ?? "")).toEqual([]);
  });

  it("refuses the upgrade to a Student not on the lower paid Tier", async () => {
    const sent = await sendMyPremiumRequest({
      choice: "upgrade",
      proofId: await proofId(),
      note: "",
    });
    expect(sent).toMatchObject({ ok: true, data: { ok: false, reason: "not-offered" } });
  });

  it("sends the upgrade from Plus at the difference in price (story 156)", async () => {
    const studentId = request.user?.id ?? "";
    const now = Date.now();
    await recordPremiumPeriod(database().db, {
      ...{ studentId, tierRank: 1, createdBy: ADMIN_ID },
      ...{ startsAt: new Date(now - 864e5), endsAt: new Date(now + 20 * 864e5) },
    });
    await sendMyPremiumRequest({ choice: "upgrade", proofId: await proofId(), note: "" });
    expect((await studentRequests(database().db, studentId))[0]).toMatchObject({
      kind: "upgrade",
      tierRank: 2,
      amount: 1000,
    });
  });

  it.each(HOSTILE_STRINGS)(
    "keeps an injection-shaped note as data and out of the log: %s",
    async (note) => {
      const sent = await sendMyPremiumRequest({ choice: "1", proofId: await proofId(), note });
      expect(sent).toMatchObject({ ok: true, data: { ok: true } });
      expect(captured.text()).not.toContain(note);
    },
  );

  it.each([
    ["no choice", { proofId: randomUUID(), note: "" }],
    ["no proof", { choice: "1", note: "" }],
    ["an over-long note", { choice: "1", proofId: randomUUID(), note: "n".repeat(501) }],
    ["a wrong type", { choice: 1, proofId: randomUUID(), note: "" }],
  ])("refuses %s", async (_name, entry) => {
    expect(await sendMyPremiumRequest(entry)).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("refuses a visitor and an Admin alike, and another origin", async () => {
    const entry = { choice: "1", proofId: randomUUID(), note: "" };
    request.user = null;
    expect(await sendMyPremiumRequest(entry)).toEqual({
      ok: true,
      data: { ok: false, reason: "invalid" },
    });
    request.user = await aUser("admin");
    expect(await sendMyPremiumRequest(entry)).toEqual({
      ok: true,
      data: { ok: false, reason: "invalid" },
    });
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await sendMyPremiumRequest(entry)).toMatchObject({
      ok: false,
      error: { code: "forbidden" },
    });
  });
});

describe("cancelling and reading back (stories 157 and 164)", () => {
  async function sentRequest(): Promise<string> {
    await sendMyPremiumRequest({ choice: "1", proofId: await proofId(), note: "" });
    const [stored] = await studentRequests(database().db, request.user?.id ?? "");
    return stored?.id ?? "";
  }

  it("cancels the Student's own waiting request", async () => {
    const requestId = await sentRequest();
    expect(await cancelMyPremiumRequest({ requestId })).toEqual({ ok: true, data: { ok: true } });
  });

  it("answers not found for another Student's request", async () => {
    const requestId = await sentRequest();
    request.user = await aUser("student");
    expect(await cancelMyPremiumRequest({ requestId })).toEqual({
      ok: true,
      data: { ok: false, reason: "not-found" },
    });
  });

  it("sends the Student and an Admin on to the proof, and nobody else", async () => {
    const requestId = await sentRequest();
    const own = await open(requestId);
    expect(own.status).toBe(303);
    expect(own.headers.get("location")).toBeTruthy();
    request.user = await aUser("admin");
    expect((await open(requestId)).status).toBe(303);
    request.user = await aUser("student");
    expect((await open(requestId)).status).toBe(404);
    request.user = null;
    expect((await open(requestId)).status).toBe(404);
  });

  it("answers not found for an unknown request, and refuses an id that is not one", async () => {
    expect((await open(randomUUID())).status).toBe(404);
    expect((await open("../x")).status).toBe(400);
  });
});
