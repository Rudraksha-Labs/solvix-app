import { asProblem } from "./problem";

describe("a refusal from Accounts, as the page's problem", () => {
  it("keeps how long to wait when slowed down", () => {
    expect(asProblem({ ok: false, reason: "slow-down", retryAfterSeconds: 900 })).toEqual({
      problem: "slow-down",
      retryAfterSeconds: 900,
    });
  });

  it("names any other problem, and nothing more", () => {
    expect(asProblem({ ok: false, reason: "wrong" })).toEqual({ problem: "wrong" });
    expect(asProblem({ ok: false, reason: "slow-down" })).toEqual({
      problem: "slow-down",
      retryAfterSeconds: 0,
    });
  });
});
