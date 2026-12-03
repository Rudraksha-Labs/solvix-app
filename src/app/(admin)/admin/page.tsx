import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../_server/admin";
import { LaterPage } from "./_components/admin-page";

export const metadata: Metadata = { title: "Overview" };

/** The admin Overview (story 174: where an Admin lands), to be built in ticket 43. */
export default async function AdminOverviewPage(): Promise<ReactNode> {
  await requireAdmin();
  return <LaterPage title="Overview" line="Today's figures and what needs you, in one place." />;
}
