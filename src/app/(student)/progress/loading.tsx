import type { ReactNode } from "react";

import { LoadingShape } from "@/components/ui/loading-shape";

/** Progress is coming: the shape of its head and cards, never a blank (DS-20). */
export default function ProgressLoading(): ReactNode {
  return <LoadingShape cards={4} />;
}
