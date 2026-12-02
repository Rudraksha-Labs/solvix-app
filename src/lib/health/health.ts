/**
 * The health address (story 269; TRD, Deployment): whether the application, the database and
 * the job worker are working, so a deploy can be checked and switched back. The application is
 * healthy when it answers and its database does; a late worker is reported, not fatal, so the
 * deploy still switches while the worker restarts.
 */

export type WorkerState = "ok" | "late" | "never-ran" | "unknown";

export type HealthReport = {
  readonly status: "ok" | "degraded" | "down";
  readonly app: "ok";
  readonly database: "ok" | "down";
  readonly worker: { readonly state: WorkerState; readonly lastRunAt: string | null };
};

export type HealthPorts = {
  readonly databaseAnswers: () => Promise<boolean>;
  readonly lastWorkerRun: () => Promise<Date | null>;
  readonly now: () => Date;
};

/** The heartbeat runs every minute; three missed beats make the worker late. */
export const WORKER_LATE_AFTER_SECONDS = 180;
const MS_PER_SECOND = 1000;

function workerState(lastRunAt: Date | null | undefined, now: Date): WorkerState {
  if (lastRunAt === undefined) return "unknown";
  if (lastRunAt === null) return "never-ran";
  const ageSeconds = (now.getTime() - lastRunAt.getTime()) / MS_PER_SECOND;
  return ageSeconds > WORKER_LATE_AFTER_SECONDS ? "late" : "ok";
}

async function readLastRun(
  ports: HealthPorts,
  databaseUp: boolean,
): Promise<Date | null | undefined> {
  if (!databaseUp) return undefined;
  try {
    return await ports.lastWorkerRun();
  } catch {
    return undefined;
  }
}

export async function checkHealth(ports: HealthPorts): Promise<HealthReport> {
  const databaseUp = await ports.databaseAnswers();
  const lastRunAt = await readLastRun(ports, databaseUp);
  const worker = {
    state: workerState(lastRunAt, ports.now()),
    lastRunAt: lastRunAt?.toISOString() ?? null,
  };
  const status = !databaseUp ? "down" : worker.state === "ok" ? "ok" : "degraded";
  return { status, app: "ok", database: databaseUp ? "ok" : "down", worker };
}

/** 503 only when the application cannot serve: its database is down. */
export function healthStatusCode(report: HealthReport): number {
  return report.status === "down" ? 503 : 200;
}
