import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * A Student page that is coming, inside the frame: the loader at once (decision 192), never a
 * blank screen.
 */
export default function StudentLoading(): ReactNode {
  return <PageLoading />;
}
