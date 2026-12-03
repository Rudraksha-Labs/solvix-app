import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "AI Marking" };

/** AI Marking, to be built in ticket 32. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="AI Marking"
      line="Flagged Markings to read, and how the Writing Marking is going."
    />
  );
}
