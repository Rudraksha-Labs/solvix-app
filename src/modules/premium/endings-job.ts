import { z } from "zod";

import type { Database } from "@/lib/db";
import { defineJob, defineQueueable, type JobDefinition } from "@/lib/entry";
import { dateWords, NEPAL_TIME_ZONE } from "@/lib/time";
import { notify } from "@/modules/notifications";

import { noticeEndedPeriods, noticeEndingPeriods, type TellPeriod } from "./endings";

/**
 * The job that tells a Student their Premium Period is ending and has ended (ticket 39; stories
 * 58 and 163; ADR 0008): three days before the end an email and a notification, and once it has
 * ended an email, each once per period. Nothing else changes: the Tier is read from the dates, so
 * the Student is on Basic the moment it ends. It runs every hour, so the ended email comes on the
 * day it ends; running it again tells nobody twice. The Tiers' names come from Settings.
 */
export const PREMIUM_ENDINGS_CRON = "20 * * * *";
export const PREMIUM_ENDINGS_TIME_ZONE = NEPAL_TIME_ZONE;

const premiumEndingsSchema = z.strictObject({});

const PREMIUM_ENDINGS_SPEC = { name: "premium-endings", schema: premiumEndingsSchema };

/** The job as the sending side sees it (a run can be queued by hand: it is safe to run twice). */
export const PREMIUM_ENDINGS = defineQueueable(PREMIUM_ENDINGS_SPEC);

type Names = readonly [string, string, string];

/** One email about a Premium Period's end, to its Student (always sent; story 258). */
export type PremiumEndingMail = {
  readonly to: string;
  readonly studentId: string;
  readonly message:
    | {
        readonly template: "premium-ending";
        readonly data: {
          readonly tier: string;
          readonly endsOn: string;
          readonly freeTier: string;
        };
      }
    | {
        readonly template: "premium-ended";
        readonly data: { readonly tier: string; readonly freeTier: string };
      };
};

export type PremiumEndingsDeps = {
  readonly db: Database;
  readonly now: () => Date;
  /** The three Tiers' names by rank (Entitlements, from Settings). */
  readonly tierNames: () => Promise<Names>;
  /** The Student's address (Accounts), or null. */
  readonly studentEmail: (studentId: string) => Promise<string | null>;
  /** Hands one mail to the Mail module's queue. */
  readonly sendMail: (mail: PremiumEndingMail, correlationId: string) => Promise<unknown>;
};

const TIERS_PAGE = "/tiers";

function endingNews(period: TellPeriod, names: Names) {
  return {
    kind: "premium-ending",
    title: `Your ${names[period.tierRank]} Premium Period ends on ${dateWords(period.endsAt)}`,
    text: `Renew on the Tiers page to carry on without a gap. After it ends you are on ${names[0]}, and every Result you earned stays.`,
    link: TIERS_PAGE,
    onceKey: `premium-ending:${period.periodId}:${period.endsAt.toISOString()}`,
  } as const;
}

type Told = { readonly ending: readonly TellPeriod[]; readonly ended: readonly TellPeriod[] };

function mailsFor(told: Told, names: Names): readonly Omit<PremiumEndingMail, "to">[] {
  const freeTier = names[0];
  const ending = told.ending.map(
    (period) =>
      ({
        studentId: period.studentId,
        message: {
          template: "premium-ending",
          data: { tier: names[period.tierRank], endsOn: dateWords(period.endsAt), freeTier },
        },
      }) as const,
  );
  const ended = told.ended.map(
    (period) =>
      ({
        studentId: period.studentId,
        message: { template: "premium-ended", data: { tier: names[period.tierRank], freeTier } },
      }) as const,
  );
  return [...ending, ...ended];
}

async function sendAll(
  deps: PremiumEndingsDeps,
  mails: readonly Omit<PremiumEndingMail, "to">[],
  correlationId: string,
): Promise<void> {
  for (const mail of mails) {
    const to = await deps.studentEmail(mail.studentId);
    if (to !== null) await deps.sendMail({ ...mail, to }, correlationId);
  }
}

export function premiumEndingsJob(
  deps: PremiumEndingsDeps,
): JobDefinition<typeof premiumEndingsSchema> {
  return defineJob({
    ...PREMIUM_ENDINGS_SPEC,
    handler: async (_data, context) => {
      const at = deps.now();
      const names = await deps.tierNames();
      const told = await deps.db.transaction(async (tx) => {
        const ending = await noticeEndingPeriods(tx, at);
        const ended = await noticeEndedPeriods(tx, at);
        await Promise.all(
          ending.map((period) => notify(tx, period.studentId, endingNews(period, names), at)),
        );
        return { ending, ended };
      });
      await sendAll(deps, mailsFor(told, names), context.correlationId);
      context.logger.info("premium endings told", {
        ending: told.ending.length,
        ended: told.ended.length,
      });
    },
  });
}
