import type { ReactNode } from "react";

import { LoadingShape } from "@/components/ui/loading-shape";

/** A test that is opening: a loading shape, never a blank screen (DS-20). */
export default function AttemptLoading(): ReactNode {
  return <LoadingShape cards={2} />;
}
