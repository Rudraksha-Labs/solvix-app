import { checkHealth, healthStatusCode, type HealthPorts } from "./health";

const NOW = new Date("2026-12-02T10:00:00Z");
const secondsAgo = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

function ports(overrides: Partial<HealthPorts>): HealthPorts {
  return {
    databaseAnswers: () => Promise.resolve(true),
    lastWorkerRun: () => Promise.resolve(secondsAgo(30)),
    now: () => NOW,
    ...overrides,
  };
}

describe("checkHealth", () => {
  it("is ok when the database answers and the worker ran lately", async () => {
    const report = await checkHealth(ports({}));
    expect(report).toEqual({
      status: "ok",
      app: "ok",
      database: "ok",
      worker: { state: "ok", lastRunAt: secondsAgo(30).toISOString() },
    });
    expect(healthStatusCode(report)).toBe(200);
  });

  it("is degraded, still 200, when the worker is late or never ran", async () => {
    const late = await checkHealth(
      ports({ lastWorkerRun: () => Promise.resolve(secondsAgo(181)) }),
    );
    expect(late).toMatchObject({ status: "degraded", worker: { state: "late" } });
    expect(healthStatusCode(late)).toBe(200);
    const never = await checkHealth(ports({ lastWorkerRun: () => Promise.resolve(null) }));
    expect(never).toMatchObject({
      status: "degraded",
      worker: { state: "never-ran", lastRunAt: null },
    });
  });

  it("is down, 503, when the database does not answer", async () => {
    const report = await checkHealth(ports({ databaseAnswers: () => Promise.resolve(false) }));
    expect(report).toMatchObject({
      status: "down",
      database: "down",
      worker: { state: "unknown" },
    });
    expect(healthStatusCode(report)).toBe(503);
  });

  it("reports the worker as unknown when its last run cannot be read", async () => {
    const report = await checkHealth(
      ports({ lastWorkerRun: () => Promise.reject(new Error("no table")) }),
    );
    expect(report).toMatchObject({
      status: "degraded",
      worker: { state: "unknown", lastRunAt: null },
    });
  });
});
