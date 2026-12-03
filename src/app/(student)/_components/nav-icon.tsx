import type { ReactNode } from "react";

import type { NavItem } from "./nav";

/** The navigation's own drawings (design system 9), copied from the prototype's paths. */
function Shape({ id }: Readonly<{ id: NavItem["id"] }>): ReactNode {
  switch (id) {
    case "home":
      return <path d="M4 11.5 12 4l8 7.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" />;
    case "tests":
      return (
        <>
          <rect x="4" y="4" width="7" height="7" rx="2" />
          <rect x="13" y="4" width="7" height="7" rx="3.5" />
          <rect x="4" y="13" width="7" height="7" rx="3.5" />
          <rect x="13" y="13" width="7" height="7" rx="2" />
        </>
      );
    case "results":
      return (
        <path d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.8L8 13.5l-4.3-4 5.8-.7z" />
      );
    case "progress":
      return (
        <>
          <path d="M4 20h16" fill="none" />
          <rect x="5" y="12" width="3.6" height="6" rx="1.2" />
          <rect x="10.2" y="8" width="3.6" height="10" rx="1.2" />
          <rect x="15.4" y="4" width="3.6" height="14" rx="1.2" />
        </>
      );
  }
}

export function NavIcon({
  id,
  className,
}: Readonly<{ id: NavItem["id"]; className?: string | undefined }>): ReactNode {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <Shape id={id} />
    </svg>
  );
}
