"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

/**
 * Shown when the page just marked news read: asks the frame once for its notification count
 * again, so the bell's badge drops at once (the frame was drawn alongside the page). Also shown
 * when a start page first notes its Test opened (decision 184): the refresh drops the pages the
 * browser kept, so going back to the Tests shows the Test no longer "New".
 */
export function NewsRead(): ReactNode {
  const router = useRouter();
  useEffect(() => {
    router.refresh();
  }, [router]);
  return null;
}
