"use client";

import { Check } from "lucide-react";
import { useTransition, type ReactNode } from "react";

import { Button } from "@/components/form/button";

import { markAllNotificationsRead } from "../notifications/actions";

/** "Mark all as read" (story 49): sunk and refused when nothing is unread (design system 10.16). */
export function MarkAllButton({ unread }: Readonly<{ unread: number }>): ReactNode {
  const [pending, start] = useTransition();
  const none = unread === 0;
  const markAll = (): void => {
    if (none || pending) return;
    start(async () => {
      await markAllNotificationsRead({});
    });
  };
  return (
    <Button variant="ghost" small aria-disabled={none || pending} onClick={markAll}>
      <Check aria-hidden="true" strokeWidth={2.4} />
      Mark all as read
    </Button>
  );
}
