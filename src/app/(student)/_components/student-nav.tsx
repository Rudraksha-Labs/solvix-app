"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useMarker } from "@/components/nav/use-marker";

import { navItemFor, STUDENT_NAV } from "./nav";
import { NavIcon } from "./nav-icon";
import styles from "./student-frame.module.css";

/**
 * The Student navigation (story 42; design system 10.14 and 11.3): a bar at the bottom of a phone,
 * in the top bar from 1080 px. The page open is marked by one maroon outline that slides from the
 * old tab to the new one (never a fill), and its icon hops; with less motion it simply moves.
 */
export function StudentNav(): ReactNode {
  const currentId = navItemFor(usePathname())?.id;
  const [attach, markerStyle] = useMarker(currentId);
  return (
    <nav className={styles["nav"]} aria-label="Main" ref={attach}>
      <i aria-hidden="true" className={styles["marker"]} style={markerStyle} data-nav-marker="" />
      {STUDENT_NAV.map((item) => {
        const current = item.id === currentId;
        return (
          <Link
            key={item.id}
            href={item.href}
            className={styles["tab"]}
            aria-current={current ? "page" : undefined}
          >
            <NavIcon id={item.id} className={current ? "hop" : undefined} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
