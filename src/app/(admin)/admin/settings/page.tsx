import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Settings" };

/** Settings, to be built in ticket 10. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Settings"
      line="Tier names, Monthly Allowances, prices, the Trial and the AI Provider."
    />
  );
}
