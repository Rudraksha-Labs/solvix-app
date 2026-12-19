import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * A ticket is coming: the loader at once (decision 192), never a blank (DS-20).
 */
export default function TicketLoading(): ReactNode {
  return <PageLoading />;
}
