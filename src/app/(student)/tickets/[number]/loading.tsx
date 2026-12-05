import type { ReactNode } from "react";

import { LoadingShape } from "@/components/ui/loading-shape";

/** A ticket is coming: the shape of its head and conversation, never a blank (DS-20). */
export default function TicketLoading(): ReactNode {
  return <LoadingShape cards={2} />;
}
