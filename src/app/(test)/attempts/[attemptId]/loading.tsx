import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";
import { LoadingShape } from "@/components/ui/loading-shape";

/**
 * A test that is opening: a loading shape, then the loader after a second (owner, 7 December
 * 2026), never a blank screen (DS-20).
 */
export default function AttemptLoading(): ReactNode {
  return (
    <PageLoading>
      <LoadingShape cards={2} />
    </PageLoading>
  );
}
