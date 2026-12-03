"use client";

import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useMarker } from "@/components/nav/use-marker";
import {
  sectionOf,
  sectionPath,
  SETTINGS_PATH,
  SETTINGS_SECTIONS,
} from "@/lib/forms/student-settings";

import styles from "./settings.module.css";

/** The section the address names, and whether it named one (`/settings` names none). */
function chosenOf(path: string): { readonly id: string; readonly named: boolean } {
  const rest = path.startsWith(`${SETTINGS_PATH}/`) ? path.slice(SETTINGS_PATH.length + 1) : "";
  return sectionOf(rest === "" ? undefined : rest.split("/")) ?? { id: "profile", named: false };
}

/**
 * The Settings page's frame (ticket 12; story 277, decision 139; design system 11.3): one
 * section at a time. On a computer the section menu sits on the left, its maroon outline sliding
 * to the chosen section, and only that section on the right (Profile first). On a phone the list
 * of sections comes first (`/settings`), then one section with "Back to Settings".
 */
export function SettingsShell({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const chosen = chosenOf(usePathname());
  const [attach, markerStyle] = useMarker(chosen.id);
  return (
    <div className={styles["page"]} data-open={chosen.named ? "" : undefined}>
      <Link href={SETTINGS_PATH} className={styles["back"]}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.6} />
        Back to Settings
      </Link>
      <div className={`${styles["head"] ?? ""} enter`}>
        <h1>Settings</h1>
        <p>Your details, your goal and how Solvix looks and writes to you.</p>
      </div>
      <div className={styles["wrap"]}>
        <nav className={styles["menu"]} aria-label="Settings sections" ref={attach}>
          <i aria-hidden="true" className={styles["marker"]} style={markerStyle} />
          {SETTINGS_SECTIONS.map((section) => (
            <Link
              key={section.id}
              href={sectionPath(section.id)}
              className={styles["jump"]}
              aria-current={section.id === chosen.id ? "page" : undefined}
            >
              <span>{section.label}</span>
              <ChevronRight aria-hidden="true" strokeWidth={2.6} />
            </Link>
          ))}
        </nav>
        <div className={styles["main"]}>{children}</div>
      </div>
    </div>
  );
}
