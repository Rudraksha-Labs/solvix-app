import { eq } from "drizzle-orm";

import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { postgresRateLimitStore } from "./postgres-store";
import {
  createRateLimiter,
  hashKey,
  memoryRateLimitStore,
  type RateLimitStore,
} from "./rate-limit";
import { rateLimitCounters } from "./tables";

const database = freshTestDatabase();
const LOGIN = { name: "login-by-address", limit: 3, windowSeconds: 60 };
const START = new Date("2026-12-02T10:00:10Z");

async function hits(store: RateLimitStore, subject: string, times: number, at: Date = START) {
  const limiter = createRateLimiter(store, () => at);
  const decisions = [];
  for (let index = 0; index < times; index += 1)
    decisions.push(await limiter.check(LOGIN, subject));
  return decisions;
}

const stores: readonly (readonly [string, () => RateLimitStore])[] = [
  ["in memory", () => memoryRateLimitStore()],
  ["in PostgreSQL", () => postgresRateLimitStore(database().db)],
];

describe.each(stores)("a rate limit kept %s", (_where, makeStore) => {
  it("allows up to the limit in a window, then refuses until the window starts again", async () => {
    const decisions = await hits(makeStore(), `a-${_where}`, 4);
    expect(decisions.map((decision) => decision.allowed)).toEqual([true, true, true, false]);
    expect(decisions.map((decision) => decision.remaining)).toEqual([2, 1, 0, 0]);
    expect(decisions[3]?.retryAfterSeconds).toBe(50);
  });

  it("counts each subject and each window apart", async () => {
    const store = makeStore();
    await hits(store, `b-${_where}`, 3);
    expect((await hits(store, `c-${_where}`, 1))[0]?.allowed).toBe(true);
    const nextWindow = new Date(START.getTime() + 60_000);
    expect((await hits(store, `b-${_where}`, 1, nextWindow))[0]).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0,
    });
  });
});

describe("the PostgreSQL store", () => {
  it("counts parallel hits exactly", async () => {
    const limiter = createRateLimiter(postgresRateLimitStore(database().db), () => START);
    const decisions = await Promise.all(
      Array.from({ length: 10 }, () => limiter.check(LOGIN, "parallel")),
    );
    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(3);
  });

  it("keeps only a hash of the subject, never the address or email itself", async () => {
    await hits(postgresRateLimitStore(database().db), "sita@example.com", 1);
    const rows = await database()
      .db.select()
      .from(rateLimitCounters)
      .where(eq(rateLimitCounters.key, hashKey(LOGIN, "sita@example.com")));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(await database().db.select().from(rateLimitCounters))).not.toContain(
      "sita",
    );
  });

  it.each(HOSTILE_STRINGS)("treats %j as data, never as SQL", async (subject) => {
    expect((await hits(postgresRateLimitStore(database().db), subject, 1))[0]?.allowed).toBe(true);
    expect(await database().db.select().from(rateLimitCounters)).not.toHaveLength(0);
  });
});
