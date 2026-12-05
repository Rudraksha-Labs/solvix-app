import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { parseSearchParams, type RawParams } from "@/lib/entry";
import { requestPageQuery } from "@/lib/forms/premium";

import { currentUser } from "../../../_server/accounts";
import { requestFor } from "../_parts/load";
import { cancelMyPremiumRequest, sendMyPremiumRequest } from "../actions";
import { RequestPageView } from "./_parts/request-page";

export const metadata: Metadata = { title: "Premium Request · Solvix" };

/**
 * The Premium Request page (ticket 37; stories 151 and 154 to 157; decision 64): opened with a
 * Tier chosen (`?tier=`) or for the upgrade (`?kind=upgrade`); anything else in the address is
 * "not found". The only page that shows how to pay. Only the Student's own requests are read.
 */
export default async function PremiumRequestPage({
  searchParams,
}: Readonly<{ searchParams: Promise<RawParams> }>): Promise<ReactNode> {
  const query = parseSearchParams(requestPageQuery, await searchParams);
  if (!query.ok) notFound();
  const user = await currentUser();
  if (user === null) notFound();
  const view = await requestFor(user.id, query.data, new Date());
  return (
    <RequestPageView view={view} send={sendMyPremiumRequest} cancel={cancelMyPremiumRequest} />
  );
}
