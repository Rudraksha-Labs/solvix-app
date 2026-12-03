import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Consultancy links" };

/** Consultancy links, to be built in ticket 15. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Consultancy links"
      line="Students asking to be linked to a Consultancy, waiting for approval."
    />
  );
}
