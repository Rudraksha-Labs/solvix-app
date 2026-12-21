import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";

import { zipFiles } from "@/lib/zip";
import type { AccountUser } from "@/modules/accounts";
import { openAttempt } from "@/modules/attempts";
import { listNotifications, notify } from "@/modules/notifications";
import { studentRequests } from "@/modules/premium";
import { importTests, publishTest } from "@/modules/question-bank";
import { changeSetting, readSetting } from "@/modules/settings";
import { studentTicket } from "@/modules/support";
import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { fakeStorage, type FakeStorage } from "@tests/support/fake-storage";
import { playingVideos } from "@tests/support/videos";

import {
  ACTIONS,
  actionsOnDisk,
  layoutsOnDisk,
  PAGES,
  pagesOnDisk,
  ROUTES,
  routesOnDisk,
  withAccess,
} from "./addresses";

// Ticket 44 (stories 85, 164, 172 and 178; spec, Security; Definition of Done, Permissions): one
// test over every page, route handler and server action Solvix has, read from disk. Each is
// refused without a login and for the wrong role, every change is refused from another origin,
// and another Student's record (an Attempt, its Result, a notification, a Premium Request and its
// proof, a support ticket and its screenshot) answers "not found" and is left as it was.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(request.headers),
  cookies: () =>
    Promise.resolve({ get: () => undefined, getAll: () => [], set: vi.fn(), delete: vi.fn() }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/app/_server/accounts", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/app/_server/accounts")>();
  return {
    ...real,
    currentUser: () => Promise.resolve(request.user),
    appQueue: () => Promise.resolve({ send: () => Promise.resolve(randomUUID()) }),
  };
});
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
vi.mock("@/modules/mail", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/mail")>();
  const fake: typeof real.sendMail = () =>
    Promise.resolve({ state: "queued", mailId: randomUUID() });
  return { ...real, sendMail: fake };
});

const ORIGIN = "http://localhost:3000";
const ELSEWHERE = "https://evil.example";
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

type Action = (...args: unknown[]) => Promise<unknown>;
type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;
type Page = (props: { params: Promise<unknown>; searchParams: Promise<unknown> }) => unknown;

/** What Student A owns: the records another Student tries to reach. */
type Owned = {
  readonly attemptId: string;
  readonly testId: string;
  readonly ticketId: string;
  readonly ticketNumber: number;
  readonly requestId: string;
  readonly notificationId: string;
};

let counter = 0;
let admin: AccountUser;
let owner: AccountUser;
let other: AccountUser;
let owned: Owned;

async function aUser(role: AccountUser["role"]): Promise<AccountUser> {
  counter += 1;
  const email = `address${String(counter)}@example.com`;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, email_confirmed, created_at, updated_at)
        VALUES ('Mina Rai', ${email}, ${role}, true, now(), now()) RETURNING id`,
  );
  return { id: rows[0]?.id ?? "", name: "Mina Rai", email, role, confirmed: true };
}

/** Call a server action the way its page does: a form action with (previous, form data). */
function call(action: Action, input: Record<string, unknown> = {}): Promise<unknown> {
  if (action.length < 2) return action(input);
  const data = new FormData();
  Object.entries(input).forEach(([name, value]) => {
    data.set(name, String(value));
  });
  return action(null, data);
}

const isFunction = (value: unknown): boolean => typeof value === "function";
const exportsOf = z.record(z.string(), z.unknown());
const anAction = z.custom<Action>(isFunction);
const aHandler = z.custom<Handler>(isFunction);
const aPage = z.custom<Page>(isFunction);

/** One export of a file under src/app, checked to be a function. */
async function exported<T>(file: string, name: string, schema: z.ZodType<T>): Promise<T> {
  const loaded: unknown = await import(file);
  return schema.parse(exportsOf.parse(loaded)[name]);
}

async function actionOf(key: string): Promise<Action> {
  const found = actionsOnDisk().get(key);
  if (found === undefined) throw new Error(`no action ${key}`);
  return exported(found.file, found.name, anAction);
}

async function handlerOf(key: string): Promise<Handler> {
  const found = routesOnDisk().get(key);
  if (found === undefined) throw new Error(`no route ${key}`);
  return exported(found.file, found.method, aHandler);
}

function defaultOf(file: string): Promise<Page> {
  return exported(file, "default", aPage);
}

/** How a page or frame answered: refused with "not found", sent elsewhere, or drawn. */
async function answerOf(draw: () => unknown): Promise<"not-found" | "redirect" | "drawn"> {
  try {
    await draw();
    return "drawn";
  } catch (error) {
    const digest = error instanceof Error && "digest" in error ? String(error.digest) : "";
    if (digest === NOT_FOUND_DIGEST) return "not-found";
    if (digest.startsWith("NEXT_REDIRECT")) return "redirect";
    throw error;
  }
}

/** The values a page's address is opened with: Student A's records where it names one. */
function paramsFor(address: string): Record<string, string> {
  const values: Record<string, string> = {
    attemptId: owned.attemptId,
    testId: owned.testId,
    number: `ST-${String(owned.ticketNumber)}`,
    id: owned.requestId,
    name: "solvix-test-format",
  };
  const names = [...address.matchAll(/\[(\w+)\]/g)].map((match) => match[1] ?? "");
  return Object.fromEntries(names.map((name) => [name, values[name] ?? randomUUID()]));
}

async function openPage(address: string, as: AccountUser | null) {
  const file = pagesOnDisk().get(address) ?? "";
  const page = await defaultOf(file);
  request.user = as;
  const params = Promise.resolve(paramsFor(address));
  return answerOf(() => page({ params, searchParams: Promise.resolve({}) }));
}

/** A route's request, as a browser on Solvix's own page would send it. */
function routeRequest(key: string, params: Record<string, string>): Request {
  const [method = "GET", address = ""] = key.split(" ");
  const path = address.replace(/\[(\w+)\]/g, (_all, name: string) => params[name] ?? "");
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { origin: ORIGIN, "content-type": "application/octet-stream" },
    body: method === "GET" ? null : new Uint8Array([1, 2, 3]),
  });
}

async function callRoute(key: string, as: AccountUser | null): Promise<number> {
  const params = paramsFor(key.split(" ")[1] ?? "");
  const handler = await handlerOf(key);
  request.user = as;
  const response = await handler(routeRequest(key, params), { params: Promise.resolve(params) });
  return response.status;
}

/** A Student action's answer for a record that is not theirs: nothing found, nothing done. */
const refusal = z.strictObject({
  ok: z.literal(true),
  data: z.union([
    z.strictObject({ ok: z.literal(false), reason: z.string() }),
    z.strictObject({ found: z.literal(false) }),
  ]),
});

function refused(answer: unknown): boolean {
  return refusal.safeParse(answer).success;
}

const keptFile = z.union([
  z.strictObject({ kept: z.literal(true), screenshotId: z.string() }),
  z.strictObject({ kept: z.literal(true), proofId: z.string() }),
]);

async function upload(route: string, bytes: Uint8Array, type: string): Promise<string> {
  const handler = await handlerOf(`POST ${route}`);
  const response = await handler(
    new Request(`${ORIGIN}${route}`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": type },
      body: bytes.slice(),
    }),
    { params: Promise.resolve({}) },
  );
  const answer = keptFile.parse(await response.json());
  return "screenshotId" in answer ? answer.screenshotId : answer.proofId;
}

const TEST = {
  format: 2,
  module: "reading",
  kind: "express",
  title: "River crossings",
  minutes: 5,
  reading: {
    passages: [
      {
        title: "Ferries",
        paragraphs: [{ letter: "A", text: "Ferries cross the river every hour." }],
        groups: [
          {
            type: "multiple_choice",
            instruction: "Choose the correct letter, A, B or C.",
            questions: [1, 2].map((number) => ({
              number,
              prompt: `Question ${String(number)}?`,
              options: [
                { id: "A", text: "One" },
                { id: "B", text: "Two" },
                { id: "C", text: "Three" },
              ],
              answers: ["B"],
            })),
          },
        ],
      },
    ],
  },
};

async function aPublishedTest(): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(TEST));
  const report = await importTests(database().db, fakeStorage().storage, {
    admin: { userId: admin.id, role: "admin" },
    zip: zipFiles([{ name: "river/test.json", bytes }]),
    sourceName: "river.zip",
    checkVideo: playingVideos,
    at: new Date(),
  });
  const testId = report.tests[0]?.testId ?? "";
  await publishTest(database().db, { adminId: admin.id, testId, at: new Date() });
  return testId;
}

async function priced(): Promise<void> {
  const { db } = database();
  const tiers = await readSetting(db, "tiers");
  const value = tiers.map((tier, rank) => ({ ...tier, price: [null, 1500, 2500][rank] ?? null }));
  await changeSetting(db, { key: "tiers", value, admin: { id: admin.id, name: "Admin" } });
}

const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

async function aPicture(): Promise<Uint8Array> {
  const create = { width: 8, height: 6, channels: 3, background: "#3d8bfd" } as const;
  return new Uint8Array(await sharp({ create }).png().toBuffer());
}

const started = z.strictObject({
  ok: z.literal(true),
  data: z.strictObject({ ok: z.literal(true), attemptId: z.string() }),
});
const opened = z.strictObject({
  ok: z.literal(true),
  data: z.strictObject({ ok: z.literal(true), ticketId: z.string(), number: z.number() }),
});

/** Student A starts the test. */
async function attemptOfA(testId: string): Promise<string> {
  request.user = owner;
  const action = await actionOf("(student)/tests/[testId]/actions.ts#startTest");
  return started.parse(await call(action, { testId })).data.attemptId;
}

/** Student A reports a problem from the test, with a screenshot. */
async function ticketOfA(attemptId: string): Promise<{ ticketId: string; number: number }> {
  request.user = owner;
  const screenshotId = await upload("/api/uploads/screenshots", await aPicture(), "image/png");
  const report = await call(await actionOf("(student)/_help/actions.ts#openMyTicket"), {
    subject: "test",
    text: "The second question will not save.",
    screenshotId,
    context: { page: `/attempts/${attemptId}`, attemptId, browser: "Firefox", width: 1440 },
  });
  return opened.parse(report).data;
}

/** Student A sends a Premium Request with a proof of payment. */
async function requestOfA(): Promise<string> {
  request.user = owner;
  const proofId = await upload("/api/uploads/proofs", PDF, "application/pdf");
  const send = await actionOf("(student)/tiers/actions.ts#sendMyPremiumRequest");
  await call(send, { choice: "1", proofId, note: "" });
  return (await studentRequests(database().db, owner.id))[0]?.id ?? "";
}

/** Student A takes a test, reports a problem with a screenshot and sends a Premium Request. */
async function ownedByA(testId: string): Promise<Owned> {
  const attemptId = await attemptOfA(testId);
  const ticket = await ticketOfA(attemptId);
  return {
    attemptId,
    testId,
    ticketId: ticket.ticketId,
    ticketNumber: ticket.number,
    requestId: await requestOfA(),
    notificationId: await aNotificationFor(owner),
  };
}

async function aNotificationFor(student: AccountUser): Promise<string> {
  await notify(database().db, student.id, {
    kind: "tests",
    title: "New Tests",
    text: "Two new Reading Tests are ready.",
    link: "/tests",
  });
  return (await listNotifications(database().db, student.id, {}))[0]?.id ?? "";
}

/** What Student A has, read again: nothing another Student does may change it. */
async function stateOfA() {
  const { db } = database();
  const opened = await openAttempt(db, {
    studentId: owner.id,
    attemptId: owned.attemptId,
    at: new Date(),
  });
  const ticket = await studentTicket(db, owner.id, owned.ticketNumber);
  return {
    attempt: opened?.state === "running" ? opened.answers : opened?.state,
    ticket: [ticket?.status, ticket?.messages.length],
    request: (await studentRequests(db, owner.id)).map((item) => item.state),
    notifications: (await listNotifications(db, owner.id, {})).map((item) => item.readAt),
  };
}

beforeAll(async () => {
  store.current = fakeStorage();
  request.headers = new Headers({ origin: ORIGIN });
  admin = await aUser("admin");
  owner = await aUser("student");
  other = await aUser("student");
  await priced();
  owned = await ownedByA(await aPublishedTest());
});

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
});

describe("the list of addresses", () => {
  it("names every page on disk, and nothing else", () => {
    expect([...pagesOnDisk().keys()].sort()).toEqual(Object.keys(PAGES).sort());
  });

  it("names every route handler on disk, and nothing else", () => {
    expect([...routesOnDisk().keys()].sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it("names every server action on disk, and nothing else", () => {
    expect([...actionsOnDisk().keys()].sort()).toEqual(Object.keys(ACTIONS).sort());
  });
});

describe("every server action", () => {
  it.each(Object.keys(ACTIONS))("%s is refused from another origin", async (key) => {
    request.headers = new Headers({ origin: ELSEWHERE });
    request.user = admin;
    expect(await call(await actionOf(key))).toMatchObject({
      ok: false,
      error: { code: "forbidden" },
    });
  });

  it.each(withAccess(ACTIONS, "admin"))(
    '%s answers "not found" to a visitor and a Student, whatever they send',
    async (key) => {
      const action = await actionOf(key);
      for (const as of [null, owner]) {
        request.user = as;
        expect(await call(action)).toEqual({ ok: true, data: { problem: "not-found" } });
        expect(await call(action, { testId: owned.testId, ticketId: owned.ticketId })).toEqual({
          ok: true,
          data: { problem: "not-found" },
        });
      }
    },
  );

  it.each(withAccess(ACTIONS, "student"))(
    "%s refuses a visitor and an Admin before reading what they send",
    async (key) => {
      const action = await actionOf(key);
      const before = await stateOfA();
      for (const as of [null, admin]) {
        request.user = as;
        const before = captured.lines().length;
        expect(await call(action, { attemptId: owned.attemptId })).toMatchObject({ ok: true });
        const logged = captured.lines().slice(before);
        expect(logged.map((line) => line["message"])).toContain("refused a student action");
      }
      expect(await stateOfA()).toEqual(before);
    },
  );
});

/** Each of Student A's records, as another Student would ask for it. */
const ANOTHER_STUDENTS = [
  [
    "(test)/attempts/[attemptId]/actions.ts#saveMyAnswers",
    () => ({ attemptId: owned.attemptId, answers: [{ number: 1, value: "B" }] }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#saveMyWriting",
    () => ({ attemptId: owned.attemptId, answers: [{ number: 1, value: "Text" }] }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#submitMyAttempt",
    () => ({ attemptId: owned.attemptId }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#cancelMyAttempt",
    () => ({ attemptId: owned.attemptId }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#startMyRecording",
    () => ({ attemptId: owned.attemptId }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#reportMyRecording",
    () => ({ attemptId: owned.attemptId, part: 0, seconds: 10, ended: false }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#holdMyRecording",
    () => ({ attemptId: owned.attemptId, part: 0 }),
  ],
  [
    "(test)/attempts/[attemptId]/actions.ts#releaseMyRecording",
    () => ({ attemptId: owned.attemptId }),
  ],
  ["(student)/notifications/actions.ts#openNotification", () => ({ id: owned.notificationId })],
  ["(student)/tiers/actions.ts#cancelMyPremiumRequest", () => ({ requestId: owned.requestId })],
  [
    "(student)/tickets/actions.ts#replyToMyTicket",
    () => ({ ticketId: owned.ticketId, text: "Mine now." }),
  ],
  ["(student)/tickets/actions.ts#markMyTicketFixed", () => ({ ticketId: owned.ticketId })],
  ["(student)/tickets/actions.ts#reopenMyTicket", () => ({ ticketId: owned.ticketId })],
] as const;

describe("another Student's records", () => {
  it.each(ANOTHER_STUDENTS)("%s leaves them as they were", async (key, input) => {
    const before = await stateOfA();
    request.user = other;
    const answer = await call(await actionOf(key), input());
    expect(answer).toMatchObject({ ok: true });
    expect(refused(answer)).toBe(true);
    expect(JSON.stringify(answer)).not.toContain(owned.ticketId);
    expect(await stateOfA()).toEqual(before);
  });

  it.each(["/results/[attemptId]", "/attempts/[attemptId]", "/tickets/[number]"])(
    'answer "not found" on the page %s',
    async (address) => {
      expect(await openPage(address, other)).toBe("not-found");
    },
  );

  it.each(withAccess(ROUTES, "owner"))(
    '%s answers "not found" to a visitor and another Student, and opens for its own',
    async (key) => {
      expect(await callRoute(key, null)).toBe(404);
      expect(await callRoute(key, other)).toBe(404);
      expect(await callRoute(key, owner)).toBe(303);
      expect(await callRoute(key, admin)).toBe(303);
    },
  );

  it("are dropped from a report's context: only the Student's own Attempt and screenshot are kept", async () => {
    request.user = other;
    const report = await actionOf("(student)/_help/actions.ts#openMyTicket");
    const forged = {
      subject: "test",
      text: "Someone else's Attempt, named on purpose.",
      context: { page: "/tests", attemptId: owned.attemptId, question: 1, browser: "x", width: 9 },
    };
    const { number } = opened.parse(await call(report, forged)).data;
    const kept = await studentTicket(database().db, other.id, number);
    expect(kept?.context).not.toHaveProperty("testTitle", "River crossings");
    expect(JSON.stringify(kept)).not.toContain(owned.testId);
    const shot = (await studentTicket(database().db, owner.id, owned.ticketNumber))?.screenshot;
    expect(shot).toBe(true);
  });
});

describe("every route handler", () => {
  it.each(withAccess(ROUTES, "admin"))(
    '%s answers "not found" to a visitor and a Student',
    async (key) => {
      expect(await callRoute(key, null)).toBe(404);
      expect(await callRoute(key, owner)).toBe(404);
    },
  );

  it.each(withAccess(ROUTES, "student"))(
    '%s answers "not found" to a visitor and an Admin',
    async (key) => {
      expect(await callRoute(key, null)).toBe(404);
      expect(await callRoute(key, admin)).toBe(404);
    },
  );
});

describe("every page", () => {
  it.each(withAccess(PAGES, "admin"))(
    '%s answers "not found" to a visitor and a Student',
    async (address) => {
      expect(await openPage(address, null)).toBe("not-found");
      expect(await openPage(address, owner)).toBe("not-found");
    },
  );

  it.each(withAccess(PAGES, "student"))(
    "%s refuses a visitor and an Admin, never relying on its frame",
    async (address) => {
      expect(await openPage(address, null)).toBe("not-found");
      expect(await openPage(address, admin)).toBe("not-found");
    },
  );

  const GUARDED_FRAMES = layoutsOnDisk()
    .filter((file) => /\((student|test)\)\/layout\.tsx$|\(admin\)\/admin\/layout\.tsx$/.test(file))
    .map((file) => [file.slice(file.indexOf("src/app/")), file] as const);

  it("guards the three frames that draw anything of a Student's or an Admin's", () => {
    expect(GUARDED_FRAMES).toHaveLength(3);
  });

  it.each(GUARDED_FRAMES)(
    "the frame %s refuses a visitor and the wrong role",
    async (name, file) => {
      const frame = await defaultOf(file);
      const draw = () => frame({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
      request.user = null;
      expect(await answerOf(draw)).not.toBe("drawn");
      request.user = name.includes("(admin)") ? owner : admin;
      expect(await answerOf(draw)).not.toBe("drawn");
    },
  );
});
