import type { ReactNode } from "react";

/**
 * The admin area's frame (TRD, Architecture). Empty until ticket 08, which adds the menu and
 * makes every admin address answer "not found" to anyone who is not an Admin.
 */
export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <div data-frame="admin" className="flex min-h-dvh flex-col">
      <header className="border-b px-4 py-3">
        <span className="font-semibold">Solvix Admin</span>
      </header>
      <main className="flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
