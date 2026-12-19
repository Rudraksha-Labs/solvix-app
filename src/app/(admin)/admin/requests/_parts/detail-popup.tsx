"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";

/**
 * A request chosen from the other waiting requests (owner, 6 December 2026): its review, with
 * Approve and Reject, in a wide pop-up over the list. Closing it goes back to the list at once, where the page was.
 */
export function DetailPopup({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>): ReactNode {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <Dialog
      open={open}
      wide
      title={title}
      onOpenChange={(next) => {
        if (next) return;
        setOpen(false);
        router.push("/admin/requests", { scroll: false });
      }}
    >
      {children}
    </Dialog>
  );
}
