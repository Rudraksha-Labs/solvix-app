import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { LaterPage } from "../_components/admin-page";

export const metadata: Metadata = { title: "Premium Requests" };

/** Premium Requests, to be built in ticket 38. */
export default async function Page(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <LaterPage
      title="Premium Requests"
      line="Requests waiting for you to check the payment and turn Premium on."
    />
  );
}
