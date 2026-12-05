import type { ReactNode } from "react";

import { SolvixMark } from "@/components/brand/solvix-mark";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { TierChip, type TierShown } from "@/components/ui/tier-badge";

import { chooseTheme } from "../../theme-actions";
import { HelpProvider } from "../_help/help-context";
import { Bell } from "./bell";
import { ProfileMenu } from "./profile-menu";
import type { ShownNotification } from "./shown-notification";
import { StudentNav } from "./student-nav";
import styles from "./student-frame.module.css";

/**
 * The Student's frame on every page (stories 42 to 47; design system 10.14, 10.15, 10.19, 12):
 * the Solvix mark, the navigation, then the Tier badge, the bell with the unread count (ticket
 * 11), the light and dark switch and the profile mark; the page, with the place of the banner
 * shown once above it (story 51; ticket 38 fills it); and the Help button at the bottom right with
 * "Report a problem" (ticket 41), kept clear of the phone's bottom bar.
 */
export function StudentFrame({
  student,
  tier,
  bell,
  banner = null,
  children,
}: Readonly<{
  student: { readonly name: string; readonly email: string };
  tier: TierShown;
  bell: { readonly unread: number; readonly latest: readonly ShownNotification[] };
  /** The banner shown once (story 51), for the page it is first shown on. */
  banner?: ReactNode;
  children: ReactNode;
}>): ReactNode {
  return (
    <HelpProvider>
      <div data-frame="student" className={styles["frame"]}>
        <a className={styles["skip"]} href="#main">
          Skip to the page
        </a>
        <header className={styles["top"]}>
          <SolvixMark />
          <StudentNav />
          <div className={styles["right"]}>
            <TierChip tier={tier} />
            <Bell unread={bell.unread} latest={bell.latest} />
            <ThemeSwitch onChoose={chooseTheme} />
            <ProfileMenu name={student.name} email={student.email} />
          </div>
        </header>
        <main id="main" tabIndex={-1} className={styles["main"]}>
          <div className={styles["banner"]} data-banner-slot="">
            {banner}
          </div>
          {children}
        </main>
      </div>
    </HelpProvider>
  );
}
