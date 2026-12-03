import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "My tickets · Solvix" };

/** My tickets (ticket 09 holds its place; ticket 41 builds it). */
export default function MyTicketsPage(): ReactNode {
  return (
    <LaterPage title="My tickets" line="The problems you report, and our replies, will be here." />
  );
}
