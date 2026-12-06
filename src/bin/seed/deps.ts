import type { Database } from "@/lib/db";
import type { Queue } from "@/lib/jobs";
import type { Logger } from "@/lib/logger";
import type { FileStorage } from "@/modules/files";
import type { VideoCheck } from "@/modules/question-bank";

/**
 * What the demo seed needs (ticket 45): the database, the file store for imported Tests, the
 * logger, YouTube's check, the sealing key for the AI Provider's stand-in key, what Accounts
 * needs to sign people up, the jobs queue and the clock. The seed reaches every module only through its public
 * interface, as the application does.
 */
export type SeedDeps = {
  readonly db: Database;
  readonly storage: FileStorage;
  readonly logger: Logger;
  readonly checkVideo: VideoCheck;
  /** Seals the stand-in AI Provider key when none is set; null leaves Marking out. */
  readonly sealingKey: Buffer | null;
  /** SESSION_SECRET and APP_URL, for Accounts. */
  readonly secret: string;
  readonly appUrl: string;
  /** The jobs queue, for the Writing Marking the worker does. */
  readonly queue: () => Promise<Queue>;
  readonly now: () => Date;
};

export type DemoLogin = {
  readonly name: string;
  readonly email: string;
  readonly password: string;
};

/** Who logs in to the demo: the Admin, and the one password every demo Student shares. */
export type DemoLogins = {
  readonly admin: DemoLogin;
  readonly studentPassword: string;
};

/** The demo's published Tests, by their title. */
export type DemoTests = ReadonlyMap<string, string>;

/** One demo Test's id by its title; the seed published every one before it asks. */
export function testOf(tests: DemoTests, title: string): string {
  const id = tests.get(title);
  if (id === undefined) throw new Error(`The demo Test "${title}" is missing.`);
  return id;
}

/** The demo Students, by their part in the demo. */
export type StudentKey = "basic" | "plus" | "max" | "trial" | "waiting";

export type DemoPeople = {
  readonly adminId: string;
  readonly adminName: string;
  readonly students: ReadonlyMap<StudentKey, string>;
};

/** One demo Student's id; the seed made every one before it asks. */
export function studentOf(people: DemoPeople, key: StudentKey): string {
  const id = people.students.get(key);
  if (id === undefined) throw new Error(`The demo Student "${key}" is missing.`);
  return id;
}

export const MINUTE_MS = 60_000;

/** A moment `minutes` before the seed's clock. */
export function minutesAgo(deps: SeedDeps, minutes: number): Date {
  return new Date(deps.now().getTime() - minutes * MINUTE_MS);
}
