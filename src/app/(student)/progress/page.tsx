import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Progress · Solvix" };

/** Progress (ticket 09 holds its place; ticket 36 builds it). */
export default function ProgressPage(): ReactNode {
  return (
    <LaterPage
      title="Progress"
      line="Where you stand in each Module against your Goal will be here."
    />
  );
}
