import type { ReactNode } from "react";

import { LoadingShape } from "@/components/ui/loading-shape";

/** My tickets is coming: the shape of its head and rows, never a blank (DS-20). */
export default function TicketsLoading(): ReactNode {
  return <LoadingShape cards={3} />;
}
