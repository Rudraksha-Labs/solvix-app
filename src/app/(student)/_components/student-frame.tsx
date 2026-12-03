import type { ReactNode } from "react";

import { SolvixMark } from "@/components/brand/solvix-mark";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { TierChip, type TierShown } from "@/components/ui/tier-badge";

import { chooseTheme } from "../../theme-actions";
import { Bell } from "./bell";
import { ProfileMenu } from "./profile-menu";
import { StudentNav } from "./student-nav";
import styles from "./student-frame.module.css";

/**
 * The Student's frame on every page (stories 42 to 47; design system 10.14, 10.15, 10.19, 12):
 * the Solvix mark, the navigation, then the Tier badge, the bell, the light and dark switch and
 * the profile mark; the page; and the Help button's place at the bottom right (ticket 41 fills it),
 * kept clear of the phone's bottom bar.
 */
export function StudentFrame({
  student,
  tier,
  children,
}: Readonly<{
  student: { readonly name: string; readonly email: string };
  tier: TierShown;
  children: ReactNode;
}>): ReactNode {
  return (
    <div data-frame="student" className={styles["frame"]}>
      <a className={styles["skip"]} href="#main">
        Skip to the page
      </a>
      <header className={styles["top"]}>
        <SolvixMark />
        <StudentNav />
        <div className={styles["right"]}>
          <TierChip tier={tier} />
          <Bell />
          <ThemeSwitch onChoose={chooseTheme} />
          <ProfileMenu name={student.name} email={student.email} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles["main"]}>
        {children}
      </main>
      <div className={styles["help"]} data-help-slot="" />
    </div>
  );
}
