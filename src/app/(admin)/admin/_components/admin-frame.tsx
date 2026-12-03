import type { ReactNode } from "react";

import { SolvixAdminMark } from "@/components/brand/solvix-mark";
import { ThemeSwitch } from "@/components/theme/theme-switch";
import { ToastProvider } from "@/components/toast/toast";
import type { AccountUser } from "@/modules/accounts";

import { chooseTheme } from "../../../theme-actions";
import { AdminMe } from "./admin-me";
import { AdminMenu } from "./admin-menu";
import styles from "./admin-frame.module.css";
import type { AdminCounts } from "./menu";

/**
 * The admin area's own frame (story 175; design system 13.1), never the Student navigation: the
 * Solvix mark with "Admin", the light and dark switch and the Admin's menu at the top, the menu of
 * admin pages, and the page.
 */
export function AdminFrame({
  admin,
  counts,
  children,
}: Readonly<{ admin: AccountUser; counts: AdminCounts; children: ReactNode }>): ReactNode {
  return (
    <div data-frame="admin" className={styles["frame"]}>
      <a className={styles["skip"]} href="#admin-main">
        Skip to the page
      </a>
      <header className={styles["top"]}>
        <SolvixAdminMark />
        <span className={styles["grow"]} />
        <ThemeSwitch onChoose={chooseTheme} />
        <AdminMe name={admin.name} email={admin.email} />
      </header>
      <AdminMenu counts={counts} />
      <main id="admin-main" tabIndex={-1} className={styles["main"]}>
        <ToastProvider>{children}</ToastProvider>
      </main>
    </div>
  );
}
