import type { ReactNode } from "react";

import { PageLoading } from "@/components/brand/page-loading";

/**
 * A section that is coming: the loader at once (decision 192), never a blank (DS-20).
 */
export default function SettingsSectionLoading(): ReactNode {
  return <PageLoading />;
}
