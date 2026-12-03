import type { Metadata } from "next";
import type { ReactNode } from "react";

import { CreditLine } from "@/components/ui/credit-line";

import { LaterPage } from "../_components/later-page";

export const metadata: Metadata = { title: "Settings · Solvix" };

/** Settings (ticket 09 holds its place; ticket 12 builds it). It ends with the credit line. */
export default function SettingsPage(): ReactNode {
  return (
    <>
      <LaterPage
        title="Settings"
        line="Your profile, Goal, password, appearance and emails will be here."
      />
      <CreditLine year={new Date().getFullYear()} />
    </>
  );
}
