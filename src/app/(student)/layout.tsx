import type { ReactNode } from "react";

/**
 * The Student side's frame (TRD, Architecture). Empty until the design system (ticket 03) and the
 * Student app shell (ticket 09): the navigation, Tier badge, bell and Help button go here.
 */
export default function StudentLayout({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <div data-frame="student" className="flex min-h-dvh flex-col">
      <header className="border-b px-4 py-3">
        <span className="font-semibold">Solvix</span>
      </header>
      <main className="flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
