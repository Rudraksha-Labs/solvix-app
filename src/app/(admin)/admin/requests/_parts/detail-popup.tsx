"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";

/**
 * A request chosen from the other waiting requests (owner, 6 December 2026): its review, with
 * Approve and Reject, in a wide pop-up over the list. Closing it goes back to the list.
 */
export function DetailPopup({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>): ReactNode {
  const router = useRouter();
  return (
    <Dialog
      open
      wide
      title={title}
      onOpenChange={(open) => {
        if (!open) router.push("/admin/requests");
      }}
    >
      {children}
    </Dialog>
  );
}
