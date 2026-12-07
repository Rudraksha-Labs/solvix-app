import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";
import { LoadingShape } from "@/components/ui/loading-shape";

/**
 * A Student page that is coming, inside the frame: a loading shape, then the loader after a second
 * (owner, 7 December 2026), never a blank screen.
 */
export default function StudentLoading(): ReactNode {
  return (
    <PageLoading>
      <LoadingShape />
    </PageLoading>
  );
}
