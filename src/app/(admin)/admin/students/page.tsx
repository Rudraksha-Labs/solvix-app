import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Students" };

/** Students, to be built in ticket 40. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Students"
      line="Every Student, their Tier, their Premium Period and their mocks."
    />
  );
}
