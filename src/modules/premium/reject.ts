import { z } from "zod";

import { recordAdminAction } from "@/lib/admin-actions";
import type { Transaction } from "@/lib/db";
import { DECISION_REASON_MAX, REQUEST_PATH } from "@/lib/forms/premium";
import { notify } from "@/modules/notifications";

import {
  lockWaiting,
  markDecided,
  refusalOf,
  tell,
  type DecideDeps,
  type Decision,
  type Refused,
} from "./decide";
import { idSchema } from "./periods";

/**
 * An Admin rejecting a Premium Request with a reason the Student reads on the request page
 * (ticket 38; stories 159 and 206): one transaction with the decision, its Admin action line and
 * the Student's notification; then the Student is emailed, without the reason. They may send a
 * new request.
 */

export type RejectRequestInput = Decision & {
  readonly requestId: string;
  readonly reason: string;
};

export type RejectRequestResult =
  { readonly ok: true; readonly tierName: string } | Refused<"invalid" | "not-found" | "decided">;

const rejectSchema = z.strictObject({
  requestId: idSchema,
  reason: z.string().trim().min(1).max(DECISION_REASON_MAX),
});

async function rejectIn(
  tx: Transaction,
  input: RejectRequestInput,
  names: readonly [string, string, string],
) {
  const request = await lockWaiting(tx, input.requestId);
  if ("ok" in request) return request;
  const tierName = names[request.tierRank];
  await markDecided(tx, request, { ...input, state: "rejected", reason: input.reason });
  await recordAdminAction(tx, {
    adminId: input.adminId,
    subject: "request",
    subjectId: request.id,
    what: `Rejected a Premium Request for ${tierName}`,
    reason: input.reason,
    at: input.at,
  });
  await notify(
    tx,
    request.studentId,
    {
      kind: "request",
      title: "Your Premium Request was not approved",
      text: "Open it to see why and send a new one.",
      link: REQUEST_PATH,
    },
    input.at,
  );
  return { ok: true as const, request, tierName };
}

/** Reject a waiting request with a reason the Student reads (stories 159 and 206). */
export async function rejectRequest(
  deps: DecideDeps,
  input: RejectRequestInput,
): Promise<RejectRequestResult> {
  const checked = rejectSchema.safeParse({ requestId: input.requestId, reason: input.reason });
  const refused = refusalOf(checked.success, input.requestId);
  if (refused !== null || !checked.success) return refused ?? { ok: false, reason: "invalid" };
  const names = await deps.tierNames();
  const done = await deps.db.transaction((tx) =>
    rejectIn(tx, { ...input, reason: checked.data.reason }, names),
  );
  if (!done.ok) return done;
  const data = { decision: "rejected", tier: done.tierName } as const;
  await tell(deps, done.request.studentId, data, input.correlationId);
  return { ok: true, tierName: done.tierName };
}
