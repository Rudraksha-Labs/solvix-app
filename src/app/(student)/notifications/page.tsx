import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Notifications · Solvix" };

/** Notifications (ticket 09 holds its place; ticket 11 builds it). */
export default function NotificationsPage(): ReactNode {
  return (
    <LaterPage
      title="Notifications"
      line="News about your Results, your Tier and your tickets will be here."
    />
  );
}
