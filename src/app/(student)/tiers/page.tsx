import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { currentUser } from "../../_server/accounts";
import { trialEndSeen } from "../_trial/actions";
import { TrialEnded } from "../_trial/trial-ended";
import { tiersFor } from "./_parts/load";
import { TiersPageView } from "./_parts/tiers-page";

export const metadata: Metadata = { title: "Tiers · Solvix" };

/**
 * The Tiers page (ticket 37; stories 28, 29 and 150 to 154; decision 83: opened from the Tier
 * badge; prototype: Premium): what each Tier includes, its Monthly Allowance and its price, the
 * Student's own Tier or Trial with its countdown, and what Entitlements offers them; a waiting
 * request as one line; and once, the line saying a Trial ended. All decided on the server.
 */
export default async function TiersPage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) notFound();
  const { shown, trialEnded } = await tiersFor(user.id, new Date());
  const ended =
    trialEnded === null ? null : <TrialEnded line={trialEnded} seen={trialEndSeen} onTiers />;
  return <TiersPageView shown={shown} ended={ended} />;
}
