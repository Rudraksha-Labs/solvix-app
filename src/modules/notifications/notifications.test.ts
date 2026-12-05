import { randomUUID } from "node:crypto";

import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  latestNotifications,
  listNotifications,
  markAllRead,
  markRead,
  markReadWhere,
  notify,
  notifyMany,
  unreadCount,
  type NotificationInput,
} from "./index";

const database = freshTestDatabase();

const marking: NotificationInput = {
  kind: "marking",
  title: "Your Writing result is ready",
  text: "Academic Writing 1 has been marked.",
  link: "/results",
};

function at(minute: number): Date {
  return new Date(Date.UTC(2026, 11, 3, 9, minute));
}

describe("notifying a Student (stories 48 to 50)", () => {
  it("writes the notification, unread, and the Student sees it first in their list", async () => {
    const { db } = database();
    const student = randomUUID();
    await notify(db, student, { ...marking, title: "Older" }, at(1));
    const result = await notify(db, student, marking, at(2));
    expect(result).toEqual({ ok: true, written: true });
    const list = await listNotifications(db, student);
    expect(list.map((item) => item.title)).toEqual(["Your Writing result is ready", "Older"]);
    expect(list[0]).toMatchObject({
      kind: "marking",
      text: "Academic Writing 1 has been marked.",
      link: "/results",
      createdAt: at(2),
      readAt: null,
    });
    expect(await unreadCount(db, student)).toBe(2);
  });

  it("refuses an unknown kind, an empty or over-long title, markup, a link out of Solvix and unknown fields, writing nothing", async () => {
    const { db } = database();
    const student = randomUUID();
    const wrong: readonly unknown[] = [
      { ...marking, kind: "lottery" },
      { ...marking, title: "" },
      { ...marking, title: "x".repeat(121) },
      { ...marking, text: "y".repeat(301) },
      { ...marking, title: "<b>Hi</b>" },
      { ...marking, link: "https://elsewhere.example" },
      { ...marking, link: "//elsewhere.example" },
      { ...marking, link: "javascript:alert(1)" },
      { ...marking, colour: "red" },
      { ...marking, onceKey: "a b" },
      { title: "No kind" },
    ];
    for (const input of wrong) {
      expect(await notify(db, student, input, at(1))).toEqual({ ok: false });
    }
    expect(await listNotifications(db, student)).toEqual([]);
  });

  it("keeps injection-shaped text without markup as plain data", async () => {
    const { db } = database();
    const student = randomUUID();
    const plain = HOSTILE_STRINGS.filter((text) => !/[<>]/.test(text));
    for (const text of plain) await notify(db, student, { ...marking, text }, at(1));
    const stored = (await listNotifications(db, student)).map((item) => item.text);
    expect(stored.sort()).toEqual([...plain].sort());
  });

  it("writes news with a once-key only once for each Student, so a job may run twice", async () => {
    const { db } = database();
    const student = randomUUID();
    const once = { ...marking, kind: "allowance", onceKey: "allowance:2026-12" } as const;
    expect(await notify(db, student, once, at(1))).toEqual({ ok: true, written: true });
    expect(await notify(db, student, once, at(2))).toEqual({ ok: true, written: false });
    expect(await listNotifications(db, student)).toHaveLength(1);
    const other = randomUUID();
    expect(await notify(db, other, once, at(2))).toEqual({ ok: true, written: true });
  });

  it("notifies many Students in one call, each once", async () => {
    const { db } = database();
    const students = Array.from({ length: 5 }, () => randomUUID());
    const tests = {
      kind: "tests",
      title: "New Tests added",
      text: "Two.",
      link: "/tests",
    } as const;
    const once = { ...tests, onceKey: "tests:batch-1" };
    expect(await notifyMany(db, students, once, at(1))).toEqual({ ok: true, written: 5 });
    expect(await notifyMany(db, students, once, at(2))).toEqual({ ok: true, written: 0 });
    expect(await notifyMany(db, [], tests, at(2))).toEqual({ ok: true, written: 0 });
    expect(await notifyMany(db, students, { ...tests, link: "http://x" }, at(2))).toEqual({
      ok: false,
    });
    for (const student of students) expect(await unreadCount(db, student)).toBe(1);
  });
});

describe("reading and marking read (story 49)", () => {
  async function sevenNotes(student: string): Promise<void> {
    for (let minute = 1; minute <= 7; minute += 1) {
      await notify(
        database().db,
        student,
        { ...marking, title: `Note ${String(minute)}` },
        at(minute),
      );
    }
  }

  it("lists only the unread ones when asked, and the latest few for the bell", async () => {
    const { db } = database();
    const student = randomUUID();
    await sevenNotes(student);
    const [oldest] = (await listNotifications(db, student)).slice(-1);
    expect(await markRead(db, student, oldest?.id ?? "", at(30))).toBe(true);
    const unread = await listNotifications(db, student, { show: "unread" });
    expect(unread.map((item) => item.title)).toEqual(
      [7, 6, 5, 4, 3, 2].map((n) => `Note ${String(n)}`),
    );
    const latest = await latestNotifications(db, student, 3);
    expect(latest.map((item) => item.title)).toEqual(["Note 7", "Note 6", "Note 5"]);
  });

  it("marks one read with the time, once, and the count drops", async () => {
    const { db } = database();
    const student = randomUUID();
    await notify(db, student, marking, at(1));
    const [item] = await listNotifications(db, student);
    const id = item?.id ?? "";
    expect(await markRead(db, student, id, at(5))).toBe(true);
    expect(await markRead(db, student, id, at(9))).toBe(true);
    expect((await listNotifications(db, student))[0]?.readAt).toEqual(at(5));
    expect(await unreadCount(db, student)).toBe(0);
  });

  it("marks all read and answers how many it marked", async () => {
    const { db } = database();
    const student = randomUUID();
    await notify(db, student, marking, at(1));
    await notify(db, student, marking, at(2));
    expect(await markAllRead(db, student, at(3))).toBe(2);
    expect(await markAllRead(db, student, at(4))).toBe(0);
    expect(await unreadCount(db, student)).toBe(0);
  });
});

describe("a Student reaches only their own notifications (spec: ownership)", () => {
  it("never lists, counts or marks another Student's", async () => {
    const { db } = database();
    const sita = randomUUID();
    const ram = randomUUID();
    await notify(db, sita, marking, at(1));
    const [sitas] = await listNotifications(db, sita);
    expect(await listNotifications(db, ram)).toEqual([]);
    expect(await latestNotifications(db, ram, 5)).toEqual([]);
    expect(await unreadCount(db, ram)).toBe(0);
    expect(await markRead(db, ram, sitas?.id ?? "", at(2))).toBe(false);
    expect(await markAllRead(db, ram, at(2))).toBe(0);
    expect(await unreadCount(db, sita)).toBe(1);
  });

  it("answers false for an id that is not a notification at all", async () => {
    const { db } = database();
    expect(await markRead(db, randomUUID(), "not-an-id", at(1))).toBe(false);
    expect(await markRead(db, randomUUID(), randomUUID(), at(1))).toBe(false);
  });
});

describe("marking read what points to a page (ticket 41: opening a ticket)", () => {
  const support: NotificationInput = {
    kind: "support",
    title: "Solvix Support replied to ST-1001",
    text: "Open the ticket to read the reply.",
    link: "/tickets/ST-1001",
  };

  it("marks read this Student's notifications of that kind that point there, and no others", async () => {
    const { db } = database();
    const sita = randomUUID();
    const ram = randomUUID();
    await notify(db, sita, support, at(1));
    await notify(db, sita, { ...support, link: "/tickets/ST-1002" }, at(2));
    await notify(db, sita, { ...marking, link: "/tickets/ST-1001" }, at(3));
    await notify(db, ram, support, at(1));
    expect(
      await markReadWhere(db, sita, { kind: "support", link: "/tickets/ST-1001" }, at(4)),
    ).toBe(1);
    expect(await unreadCount(db, sita)).toBe(2);
    expect(await unreadCount(db, ram)).toBe(1);
    expect(
      await markReadWhere(db, sita, { kind: "support", link: "/tickets/ST-1001" }, at(5)),
    ).toBe(0);
  });
});
