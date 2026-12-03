import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";
import { NEPAL_TIME_ZONE } from "@/lib/time";
import { notify } from "@/modules/notifications";

import { noticeEndedTrials, type EndedTrial } from "./trials";

/**
 * The daily job (spec, Tiers, Premium and the Trial; stories 29 and 50): every Trial that has run
 * out is told to its Student once. Nothing else changes: the Tier is read from the dates, so the
 * Student is on Basic from the moment it ends. The Tiers' names come from Settings, given by the
 * worker (Entitlements reads them).
 */
export const TRIALS_ENDED_CRON = "10 0 * * *";
export const TRIALS_ENDED_TIME_ZONE = NEPAL_TIME_ZONE;

const trialsEndedSchema = z.strictObject({});

const TRIALS_ENDED_SPEC = { name: "trials-ended", schema: trialsEndedSchema };

/** The job as the sending side sees it (a run can be queued by hand: it is safe to run twice). */
export const TRIALS_ENDED = defineQueueable(TRIALS_ENDED_SPEC);

export type TrialsEndedDeps = {
  readonly db: Database;
  readonly now: () => Date;
  /** The three Tiers' names by rank (Entitlements, from Settings). */
  readonly tierNames: () => Promise<readonly [string, string, string]>;
};

function endedNews(trial: EndedTrial, names: readonly [string, string, string]) {
  const tier = names[trial.tierRank];
  return {
    kind: "trial",
    title: `Your ${tier} Trial has ended`,
    text: `You are on ${names[0]} now, and every Result you earned stays. Send a Premium Request for ${tier} to carry on.`,
    link: "/tiers",
    onceKey: `trial-ended:${trial.trialId}`,
  } as const;
}

export function trialsEndedJob(deps: TrialsEndedDeps): JobDefinition<typeof trialsEndedSchema> {
  return defineJob({
    ...TRIALS_ENDED_SPEC,
    handler: async (_data, context) => {
      const at = deps.now();
      const names = await deps.tierNames();
      const ended = await deps.db.transaction(async (tx) => {
        const found = await noticeEndedTrials(tx, at);
        await Promise.all(
          found.map((trial) => notify(tx, trial.studentId, endedNews(trial, names), at)),
        );
        return found.length;
      });
      context.logger.info("trial endings told", { ended });
    },
  });
}
