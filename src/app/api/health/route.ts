import { databaseAnswers, getDatabase } from "@/lib/db";
import { defineRoute, noInput } from "@/lib/entry/server";
import { checkHealth, healthStatusCode } from "@/lib/health";
import { lastWorkerRun } from "@/lib/worker-heartbeat";

/** The health address (story 269): the application, the database and the worker's last run. */
export const GET = defineRoute({ params: noInput, query: noInput, body: noInput }, async () => {
  const db = getDatabase();
  const report = await checkHealth({
    databaseAnswers: () => databaseAnswers(db),
    lastWorkerRun: () => lastWorkerRun(db),
    now: () => new Date(),
  });
  return Response.json(report, {
    status: healthStatusCode(report),
    headers: { "Cache-Control": "no-store" },
  });
});
