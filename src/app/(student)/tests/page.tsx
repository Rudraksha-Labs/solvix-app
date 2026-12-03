import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Tests · Solvix" };

/** Tests (ticket 09 holds its place; ticket 24 builds it). */
export default function TestsPage(): ReactNode {
  return (
    <LaterPage title="Tests" line="Every Express Mock and Module Mock you can take will be here." />
  );
}
