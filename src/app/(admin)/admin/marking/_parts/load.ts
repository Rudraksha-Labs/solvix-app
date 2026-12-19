import "server-only";

import type { TierShown } from "@/components/ui/tier-badge";
import type { Executor } from "@/lib/db";
import { getEnv, serverAiProvider } from "@/lib/env";
import { AI_PROVIDER_WORDS } from "@/lib/forms/ai-provider";
import { adminNamesByIds, studentsByIds } from "@/modules/accounts";
import { tierNames } from "@/modules/entitlements";
import {
  failedMarkings,
  flaggedMarkings,
  markingMonth,
  markingSample,
  writingBand,
  type MarkingToRead,
} from "@/modules/marking";
import { readSetting } from "@/modules/settings";

import { aiProviderFieldsOf, aiProviderShownOf } from "../../settings/words";
import type { AiMarkingShown, MarkingShown, ProviderShown, SampleShown } from "./shown";

/**
 * What the AI Marking page shows (ticket 32), read on the server: the Marking module's lists,
 * the Students' and Admins' names from Accounts and the Tier names from Settings. The API key
 * stays here: only the provider and model go to the page.
 */

type Names = {
  readonly students: ReadonlyMap<string, string>;
  readonly admins: ReadonlyMap<string, string>;
  readonly tiers: readonly [string, string, string];
};

const RANKS = [0, 1, 2] as const;

function tierOf(marking: MarkingToRead, tiers: Names["tiers"]): TierShown {
  const rank = RANKS.find((one) => one === marking.tierRank) ?? 0;
  return { name: tiers[rank], rank, trial: marking.trial };
}

function shownOf(marking: MarkingToRead, names: Names): MarkingShown {
  return {
    ...marking,
    student: names.students.get(marking.studentId) ?? "A Student",
    tier: tierOf(marking, names.tiers),
    readBy: marking.read === null ? null : (names.admins.get(marking.read.adminId) ?? null),
  };
}

function bandOf(tasks: readonly MarkingShown[]): number {
  const one = tasks.find((task) => task.task === 1)?.band ?? null;
  const two = tasks.find((task) => task.task === 2)?.band ?? null;
  return one !== null && two !== null ? writingBand(one, two) : (one ?? two ?? 0);
}

function samplesOf(markings: readonly MarkingShown[]): readonly SampleShown[] {
  const attempts = [...new Set(markings.map((marking) => marking.attemptId))];
  return attempts.flatMap((attemptId) => {
    const tasks = markings.filter((marking) => marking.attemptId === attemptId);
    const [first] = tasks;
    if (first === undefined) return [];
    const { student, title, markedAt } = first;
    return [{ attemptId, student, title, markedAt, band: bandOf(tasks), tasks }];
  });
}

async function namesFor(
  db: Executor,
  rows: readonly MarkingToRead[],
  studentIds: readonly string[],
) {
  const admins = rows.flatMap((row) => (row.read === null ? [] : [row.read.adminId]));
  const students = await studentsByIds(db, [...studentIds, ...rows.map((row) => row.studentId)]);
  return {
    students: new Map(students.map((student) => [student.id, student.name])),
    admins: await adminNamesByIds(db, admins),
    tiers: await tierNames(db),
  };
}

/** The AI Provider Marking uses: the server's when its environment sets one, else the Setting. */
async function providerShown(db: Executor): Promise<ProviderShown> {
  const server = serverAiProvider(getEnv());
  const shown =
    server === null
      ? aiProviderShownOf(await readSetting(db, "aiProvider"))
      : { ...server, keyEnding: "" };
  if (shown === null) return null;
  const { model, callsPerMinute } = shown;
  const provider = AI_PROVIDER_WORDS[shown.provider];
  return { provider, model, callsPerMinute, draft: aiProviderFieldsOf(shown) };
}

type Read = {
  readonly month: Awaited<ReturnType<typeof markingMonth>>;
  readonly failed: Awaited<ReturnType<typeof failedMarkings>>;
  readonly flagged: Awaited<ReturnType<typeof flaggedMarkings>>;
  readonly sample: Awaited<ReturnType<typeof markingSample>>;
};

async function readAll(db: Executor, now: Date): Promise<Read> {
  const [month, failed, flagged, sample] = await Promise.all([
    markingMonth(db, now),
    failedMarkings(db),
    flaggedMarkings(db),
    markingSample(db),
  ]);
  return { month, failed, flagged, sample };
}

async function namesOfRead(db: Executor, read: Read): Promise<Names> {
  const { flagged, sample } = read;
  const all = [...flagged.toRead, ...flagged.read, ...sample.markings];
  return namesFor(
    db,
    all,
    read.failed.map((row) => row.studentId),
  );
}

export async function aiMarkingShown(db: Executor, now: Date): Promise<AiMarkingShown> {
  const read = await readAll(db, now);
  const names = await namesOfRead(db, read);
  const shown = (rows: readonly MarkingToRead[]) => rows.map((row) => shownOf(row, names));
  return {
    ...{
      now,
      month: read.month,
      toRead: shown(read.flagged.toRead),
      read: shown(read.flagged.read),
    },
    failed: read.failed.map((row) => ({
      ...row,
      student: names.students.get(row.studentId) ?? "A Student",
    })),
    sample: samplesOf(shown(read.sample.markings)),
    provider: await providerShown(db),
  };
}
