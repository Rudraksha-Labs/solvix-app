import type { ReactNode } from "react";

import { LoadingShape } from "@/components/ui/loading-shape";

/** A Student page that is coming, inside the frame: a loading shape, never a blank screen. */
export default function StudentLoading(): ReactNode {
  return <LoadingShape />;
}
