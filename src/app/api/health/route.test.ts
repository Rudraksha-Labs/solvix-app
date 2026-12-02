import { freshTestDatabase } from "@tests/support/database";

import { recordWorkerRun } from "@/lib/worker-heartbeat";

import { GET } from "./route";

const database = freshTestDatabase();
vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
vi.mock("@/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/db")>();
  return { ...real, getDatabase: () => database().db };
});

const call = (url = "http://localhost:3000/api/health"): Promise<Response> =>
  GET(new Request(url), { params: Promise.resolve({}) });

describe("GET /api/health (story 269)", () => {
  it("reports the application and the database, and a worker that never ran", async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "degraded",
      app: "ok",
      database: "ok",
      worker: { state: "never-ran", lastRunAt: null },
    });
  });

  it("reports when the worker last ran", async () => {
    const ranAt = new Date();
    await recordWorkerRun(database().db, ranAt);
    expect(await (await call()).json()).toMatchObject({
      status: "ok",
      worker: { state: "ok", lastRunAt: ranAt.toISOString() },
    });
  });

  it("refuses a query parameter it does not know", async () => {
    expect((await call("http://localhost:3000/api/health?verbose=1")).status).toBe(400);
  });
});
