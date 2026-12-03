import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Tiers · Solvix" };

/** Tiers (ticket 09 holds its place; ticket 37 builds it). */
export default function TiersPage(): ReactNode {
  return (
    <LaterPage
      title="Tiers"
      line="What each Tier includes, and how to ask for Premium, will be here."
    />
  );
}
