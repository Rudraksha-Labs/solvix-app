import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { recordPremiumPeriod, recordTrial } from "@/modules/premium";
import { openTicket } from "@/modules/support";
import { freshTestDatabase } from "@tests/support/database";

import { overviewFacts } from "./load";
import { todayItems } from "./words";

// Ticket 43 (stories 180 and 181): the Overview's facts, each from the module that owns it, with
// the Students named from Accounts.

const database = freshTestDatabase();
const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number): Date => new Date(NOW.getTime() + n * DAY);
let counter = 0;

async function aStudent(name: string): Promise<string> {
  counter += 1;
  const { rows } = await database().db.execute<{ id: string }>(
    sql`INSERT INTO users (name, email, role, created_at, updated_at)
        VALUES (${name}, ${`overview${String(counter)}@example.com`}, 'student', now(), now())
        RETURNING id`,
  );
  return rows[0]?.id ?? "";
}

async function aTicket(studentId: string, at: Date) {
  const opened = await openTicket(
    {
      db: database().db,
      limiter: createRateLimiter(memoryRateLimitStore()),
      contextOf: () => Promise.resolve(null),
    },
    {
      studentId,
      entry: {
        subject: "test",
        text: "The recording stopped in part 2.",
        context: { page: "/tests", browser: "Chrome on Android", width: 390 },
      },
      address: "203.0.113.40",
      at,
    },
  );
  if (!opened.ok) throw new Error("not opened");
  return opened;
}

describe("the Overview's facts (stories 180 and 181)", () => {
  it("are all zero, with nothing waiting, in an empty Solvix", async () => {
    const facts = await overviewFacts(database().db, NOW);
    expect(facts).toMatchObject({
      students: 0,
      premium: 0,
      trial: 0,
      publishedTests: 0,
      requests: { count: 0, oldest: null },
      links: { count: 0, oldest: null },
      marking: { failed: 0, flagged: 0 },
      unplayable: [],
      ending: [],
      tickets: { count: 0, oldest: null },
    });
    expect(todayItems(facts)).toEqual([]);
  });

  it("counts Students, Premium and Trials, and names who is ending and the oldest ticket", async () => {
    const mina = await aStudent("Mina Gurung");
    const kabita = await aStudent("Kabita Magar");
    const ravi = await aStudent("Ravi Shah");
    await recordPremiumPeriod(database().db, {
      ...{ studentId: mina, tierRank: 2, startsAt: days(-25), endsAt: days(4) },
      createdBy: randomUUID(),
    });
    await recordTrial(database().db, {
      studentId: ravi,
      tierRank: 1,
      startsAt: NOW,
      endsAt: days(3),
    });
    const ticket = await aTicket(kabita, days(-1));
    await aTicket(mina, NOW);
    const facts = await overviewFacts(database().db, NOW);
    expect(facts).toMatchObject({ students: 3, premium: 1, trial: 1 });
    expect(facts.ending).toEqual([
      expect.objectContaining({ studentId: mina, name: "Mina Gurung", endsAt: days(4) }),
    ]);
    expect(facts.tickets).toEqual({
      count: 2,
      oldest: {
        number: ticket.number,
        name: "Kabita Magar",
        title: "The recording stopped in part 2.",
      },
    });
  });
});
