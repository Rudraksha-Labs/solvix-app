import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * An admin page that is coming (DS-20), inside the admin frame: the loader at once (decision 192),
 * never a blank screen. The frame's guard has already run.
 */
export default function AdminLoading(): ReactNode {
  return <PageLoading />;
}
