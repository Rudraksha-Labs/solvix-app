import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Support" };

/** Support, to be built in ticket 42. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage title="Support" line="Support tickets from Students, to reply to and resolve." />
  );
}
