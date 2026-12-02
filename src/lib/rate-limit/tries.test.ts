import { checkTries, createRateLimiter, memoryRateLimitStore, type TryLimit } from "./index";

const LOG_IN: TryLimit = {
  name: "log-in",
  byAddress: { limit: 4, windowSeconds: 600 },
  byAccount: { limit: 2, windowSeconds: 900 },
};
const START = new Date("2026-12-02T10:00:00Z");

function limiterAt(clock: { now: Date }) {
  return createRateLimiter(memoryRateLimitStore(), () => clock.now);
}

async function tries(
  check: () => Promise<{ allowed: boolean }>,
  times: number,
): Promise<boolean[]> {
  const answers: boolean[] = [];
  for (let index = 0; index < times; index += 1) answers.push((await check()).allowed);
  return answers;
}

describe("limiting tries by network address and by account", () => {
  it("slows an account down after its limit, from any address, and says for how long", async () => {
    const clock = { now: START };
    const limiter = limiterAt(clock);
    const from = (address: string) =>
      checkTries(limiter, LOG_IN, { address, account: "sita@example.com" });
    expect(await tries(() => from("10.0.0.1"), 2)).toEqual([true, true]);
    expect(await from("10.0.0.2")).toEqual({ allowed: false, retryAfterSeconds: 900 });
  });

  it("slows an address down after its limit, whichever accounts it tries", async () => {
    const limiter = limiterAt({ now: START });
    let counter = 0;
    const next = () => {
      counter += 1;
      return checkTries(limiter, LOG_IN, { address: "10.0.0.9", account: `s${String(counter)}` });
    };
    expect(await tries(next, 5)).toEqual([true, true, true, true, false]);
  });

  it("lets the account try again once the clock has moved past the wait", async () => {
    const clock = { now: START };
    const limiter = limiterAt(clock);
    const check = () => checkTries(limiter, LOG_IN, { address: "10.0.0.1", account: "ram" });
    await tries(check, 3);
    clock.now = new Date(START.getTime() + 899_000);
    expect((await check()).allowed).toBe(false);
    clock.now = new Date(START.getTime() + 900_000);
    expect(await check()).toEqual({ allowed: true });
  });

  it("counts only the address when no account is known yet", async () => {
    const limiter = limiterAt({ now: START });
    const check = () => checkTries(limiter, LOG_IN, { address: "10.0.0.3" });
    expect(await tries(check, 5)).toEqual([true, true, true, true, false]);
  });

  it("answers the longer wait when both limits are passed", async () => {
    const limiter = limiterAt({ now: START });
    const tight: TryLimit = { ...LOG_IN, byAddress: { limit: 1, windowSeconds: 60 } };
    const check = () => checkTries(limiter, tight, { address: "10.0.0.4", account: "gita" });
    await tries(check, 2);
    expect(await check()).toEqual({ allowed: false, retryAfterSeconds: 900 });
  });

  it("keeps each kind of try apart", async () => {
    const limiter = limiterAt({ now: START });
    const who = { address: "10.0.0.5", account: "hari" };
    await tries(() => checkTries(limiter, LOG_IN, who), 3);
    const reset = { ...LOG_IN, name: "reset" };
    expect(await checkTries(limiter, reset, who)).toEqual({ allowed: true });
  });
});
