import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Consultancies" };

/** Consultancies, to be built in ticket 13. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Consultancies"
      line="The Consultancies that refer Students, each with its Partner Code."
    />
  );
}
