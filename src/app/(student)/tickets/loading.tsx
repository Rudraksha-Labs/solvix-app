import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";
import { LoadingShape } from "@/components/ui/loading-shape";

/**
 * My tickets is coming: the shape of its head and rows, then the loader after a second (owner, 7
 * December 2026), never a blank (DS-20).
 */
export default function TicketsLoading(): ReactNode {
  return (
    <PageLoading>
      <LoadingShape cards={3} />
    </PageLoading>
  );
}
