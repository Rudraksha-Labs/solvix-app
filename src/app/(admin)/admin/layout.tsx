import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { waitingLinkCount } from "@/modules/consultancies";
import { waitingRequestCount } from "@/modules/premium";

import { requireAdmin } from "../../_server/admin";
import { AdminFrame } from "./_components/admin-frame";

export const metadata: Metadata = {
  title: { template: "%s · Solvix Admin", default: "Solvix Admin" },
};

/**
 * The admin area (story 175; spec, Architecture): its own frame, behind the one guard. Anyone who
 * is not an Admin gets "not found" (story 178). The menu's waiting counts are filled by the
 * tickets that build Premium Requests (38: done), Consultancy links (15: done) and Support (42).
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  const admin = await requireAdmin();
  const [links, requests] = await Promise.all([
    waitingLinkCount(getDatabase()),
    waitingRequestCount(getDatabase()),
  ]);
  return (
    <AdminFrame admin={admin} counts={{ links, requests }}>
      {children}
    </AdminFrame>
  );
}
