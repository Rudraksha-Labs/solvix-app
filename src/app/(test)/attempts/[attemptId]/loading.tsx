import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * A test that is opening: the loader at once (decision 192), never a blank screen (DS-20).
 */
export default function AttemptLoading(): ReactNode {
  return <PageLoading />;
}
