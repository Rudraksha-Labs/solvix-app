import { randomUUID } from "node:crypto";

import { captured } from "@tests/support/captured-logger";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { AccountUser } from "@/modules/accounts";
import { listNotifications, notify, unreadCount } from "@/modules/notifications";

import { markAllNotificationsRead, openNotification } from "./actions";

// Ticket 11: the Notifications actions. Same origin, a strict schema, a logged-in Student, and
// only the Student's own notifications (spec: every Student request is checked for ownership).

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted((): { headers: Headers; user: AccountUser | null } => ({
  headers: new Headers(),
  user: null,
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../_server/accounts", () => ({ currentUser: () => Promise.resolve(request.user) }));
const database = freshTestDatabase();
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});
const ORIGIN = "http://localhost:3000";
const note = { kind: "marking", title: "Ready", text: "Marked.", link: "/results" } as const;

function student(): AccountUser {
  return {
    id: randomUUID(),
    name: "Sita",
    email: "s@example.com",
    role: "student",
    confirmed: true,
  };
}

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
  request.user = student();
});

async function firstId(studentId: string): Promise<string> {
  const [item] = await listNotifications(database().db, studentId);
  return item?.id ?? "";
}

describe("opening a notification", () => {
  it("marks the Student's own one read", async () => {
    const me = request.user?.id ?? "";
    await notify(database().db, me, note);
    const id = await firstId(me);
    expect(await openNotification({ id })).toEqual({ ok: true, data: { found: true } });
    expect(await unreadCount(database().db, me)).toBe(0);
    expect(captured.text()).toContain("notification opened");
  });

  it("answers not found for another Student's, and leaves it unread", async () => {
    const other = randomUUID();
    await notify(database().db, other, note);
    const id = await firstId(other);
    expect(await openNotification({ id })).toEqual({ ok: true, data: { found: false } });
    expect(await unreadCount(database().db, other)).toBe(1);
  });

  it.each([
    ["a visitor", null],
    ["an Admin", { ...student(), role: "admin" } satisfies AccountUser],
  ])("refuses %s", async (_who, user) => {
    request.user = user;
    expect(await openNotification({ id: randomUUID() })).toEqual({
      ok: true,
      data: { found: false },
    });
  });

  it("refuses a call from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await openNotification({ id: randomUUID() })).toMatchObject({ ok: false });
  });

  const refusals: readonly (readonly [string, unknown])[] = [
    ["a wrong type", { id: 5 }],
    ["a missing field", {}],
    ["an unknown field", { id: randomUUID(), readAt: "2020-01-01" }],
    ["an over-long value", { id: "a".repeat(500) }],
    ...HOSTILE_STRINGS.map((text) => [`the text ${text}`, { id: text }] as const),
  ];

  it.each(refusals)("refuses %s", async (_case, input) => {
    expect(await openNotification(input)).toMatchObject({ ok: false });
  });
});

describe("Mark all as read", () => {
  it("marks only the Student's own, and says how many", async () => {
    const me = request.user?.id ?? "";
    const other = randomUUID();
    await notify(database().db, me, note);
    await notify(database().db, me, note);
    await notify(database().db, other, note);
    expect(await markAllNotificationsRead({})).toEqual({ ok: true, data: { marked: 2 } });
    expect(await unreadCount(database().db, me)).toBe(0);
    expect(await unreadCount(database().db, other)).toBe(1);
  });

  it("refuses a visitor, an unknown field and another origin", async () => {
    request.user = null;
    expect(await markAllNotificationsRead({})).toEqual({ ok: true, data: { marked: 0 } });
    request.user = student();
    expect(await markAllNotificationsRead({ all: true })).toMatchObject({ ok: false });
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await markAllNotificationsRead({})).toMatchObject({ ok: false });
  });
});
