import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Question Bank" };

/** Question Bank, to be built in ticket 17. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Question Bank"
      line="Every Test, as Draft, Published or Hidden, and importing new ones."
    />
  );
}
