import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Results · Solvix" };

/** Results (ticket 09 holds its place; ticket 34 builds it). */
export default function ResultsPage(): ReactNode {
  return <LaterPage title="Results" line="Every Result you have, newest first, will be here." />;
}
