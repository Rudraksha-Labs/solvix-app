import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";
import { NEPAL_TIME_ZONE } from "@/lib/time";
import type { FileStorage } from "@/modules/files";

import { checkVersions, publishedListeningVersions, type PublishedVersion } from "./checks";
import { brokenLines, recordingsOf } from "./recordings";
import type { VideoCheck } from "./video-check";

/**
 * Every morning (story 233; ADR 0005): every recording of every published Listening Test is
 * checked, a YouTube video still embeddable and an audio file still in the store. A Test whose
 * newest version has a recording that cannot be played is marked in the Question Bank list (the
 * check is written) and every active Admin is emailed the list, each morning until it is fixed.
 * Titles are Admins' own text; nothing else of a Test goes in the email.
 */
export const RECORDING_CHECKS_CRON = "30 6 * * *";
export const RECORDING_CHECKS_TIME_ZONE = NEPAL_TIME_ZONE;

/** Tests named in one email; anything more is on the Question Bank page. */
export const MAX_BROKEN_IN_MAIL = 50;

const recordingChecksSchema = z.strictObject({});

const RECORDING_CHECKS_SPEC = { name: "recording-checks", schema: recordingChecksSchema };

/** The job as the sending side sees it (it is safe to run twice). */
export const RECORDING_CHECKS = defineQueueable(RECORDING_CHECKS_SPEC);

export type BrokenTest = { readonly title: string; readonly problems: readonly string[] };

export type RecordingsMailRequest = {
  readonly to: string;
  readonly message: {
    readonly template: "recordings-broken";
    readonly data: { readonly tests: readonly BrokenTest[] };
  };
};

export type RecordingChecksDeps = {
  readonly db: Database;
  readonly storage: FileStorage;
  readonly checkVideo: VideoCheck;
  readonly now: () => Date;
  /** Every active Admin's address (Accounts). */
  readonly adminEmails: () => Promise<readonly string[]>;
  /** Hands one mail to the Mail module's queue. */
  readonly sendMail: (request: RecordingsMailRequest, correlationId: string) => Promise<unknown>;
};

function newestOfEach(versions: readonly PublishedVersion[]): readonly PublishedVersion[] {
  const newest = new Map<string, PublishedVersion>();
  versions.forEach((version) => {
    const seen = newest.get(version.testId);
    if (seen === undefined || seen.number < version.number) newest.set(version.testId, version);
  });
  return [...newest.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** Checks every published Listening recording; answers the Tests that cannot be played. */
export async function checkPublishedRecordings(
  deps: Pick<RecordingChecksDeps, "db" | "storage" | "checkVideo" | "now">,
): Promise<{ readonly checked: number; readonly broken: readonly BrokenTest[] }> {
  const versions = await publishedListeningVersions(deps.db);
  await checkVersions({ ...deps, at: deps.now() }, versions);
  const newest = newestOfEach(versions);
  const parts = await recordingsOf(deps.db, newest);
  const broken = newest.flatMap((version) => {
    const problems = brokenLines(parts.get(version.versionId) ?? []);
    return problems.length === 0 ? [] : [{ title: version.title, problems: problems.slice(0, 4) }];
  });
  return { checked: newest.length, broken };
}

/** Emails every active Admin the Tests that cannot be played; answers how many were told. */
async function tellAdmins(
  deps: RecordingChecksDeps,
  broken: readonly BrokenTest[],
  correlationId: string,
): Promise<number> {
  if (broken.length === 0) return 0;
  const admins = await deps.adminEmails();
  const message = {
    template: "recordings-broken",
    data: { tests: broken.slice(0, MAX_BROKEN_IN_MAIL) },
  } as const;
  for (const to of admins) await deps.sendMail({ to, message }, correlationId);
  return admins.length;
}

export function recordingChecksJob(
  deps: RecordingChecksDeps,
): JobDefinition<typeof recordingChecksSchema> {
  return defineJob({
    ...RECORDING_CHECKS_SPEC,
    handler: async (_data, context) => {
      const { checked, broken } = await checkPublishedRecordings(deps);
      const told = await tellAdmins(deps, broken, context.correlationId);
      context.logger.info("listening recordings checked", {
        tests: checked,
        broken: broken.length,
        told,
      });
    },
  });
}
