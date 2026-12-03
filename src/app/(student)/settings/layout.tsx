import type { ReactNode } from "react";

import { CreditLine } from "@/components/ui/credit-line";

import { SettingsShell } from "./_components/settings-shell";

/**
 * The Student's Settings page (ticket 12; stories 15 and 277): the heading, the section menu and
 * the chosen section; the credit line is always last (story 275). The Student layout has already
 * checked the login on the server.
 */
export default function SettingsLayout({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <>
      <SettingsShell>{children}</SettingsShell>
      <CreditLine year={new Date().getFullYear()} />
    </>
  );
}
