import "server-only";

import { getDatabase } from "@/lib/db";
import type { RequestPageQuery } from "@/lib/forms/premium";
import { tiersPage } from "@/modules/entitlements";
import { studentRequests } from "@/modules/premium";
import type { PaymentShown } from "@/lib/forms/payment-methods";
import { fileStorage } from "@/modules/files";
import { paymentPictureAddresses, readSetting, type SettingValues } from "@/modules/settings";

import { homeTrial } from "../../_trial/home-trial";
import { requestView, type RequestView } from "./request-view";
import { tiersView, type TiersShown } from "./tiers-view";
import { periodWords } from "./words";

/**
 * What the Tiers page and the Premium Request page read, for one Student, on the server: the
 * page from Entitlements, their own requests, and the Premium Settings (the default period and
 * the payment instructions with the price line). Read fresh on every visit (ADR 0003).
 */
async function readFor(studentId: string, now: Date) {
  const db = getDatabase();
  const [page, requests, premium] = await Promise.all([
    tiersPage(db, studentId, now),
    studentRequests(db, studentId),
    readSetting(db, "premium"),
  ]);
  return { page, requests, premium, per: periodWords(premium.defaultPeriodMonths) };
}

export async function tiersFor(
  studentId: string,
  now: Date,
): Promise<{ readonly shown: TiersShown; readonly trialEnded: string | null }> {
  const [read, trial] = await Promise.all([readFor(studentId, now), homeTrial(studentId, now)]);
  const waiting = read.requests.find((request) => request.state === "waiting") ?? null;
  return { shown: tiersView(read.page, read.per, waiting), trialEnded: trial.ended };
}

/** A payment picture stays readable for an hour, so a pop-up left open still shows it. */
const PICTURE_SECONDS = 60 * 60;

/**
 * The Payment Methods as the page shows them (ticket 03): each picture by an address the
 * Settings module gives only for a file the current Premium Setting names.
 */
async function methodsShown(premium: SettingValues["premium"], now: Date): Promise<PaymentShown[]> {
  const addresses = await paymentPictureAddresses(getDatabase(), fileStorage(), {
    at: now,
    seconds: PICTURE_SECONDS,
  });
  return premium.paymentMethods.map(({ id, provider, name, steps, pictureFileId }) => ({
    ...{ id, provider, name, steps },
    pictureUrl: addresses.get(pictureFileId) ?? null,
  }));
}

export async function requestFor(
  studentId: string,
  query: RequestPageQuery,
  now: Date,
): Promise<RequestView> {
  const read = await readFor(studentId, now);
  return requestView({
    ...{ page: read.page, requests: read.requests, query, now, per: read.per },
    instructions: read.premium.paymentInstructions,
    priceLine: read.premium.priceLine,
    methods: await methodsShown(read.premium, now),
  });
}
