import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * A page that is coming: the loader at once (decision 192), never a blank screen (DS-20).
 */
export default function AuthLoading(): ReactNode {
  return <PageLoading />;
}
