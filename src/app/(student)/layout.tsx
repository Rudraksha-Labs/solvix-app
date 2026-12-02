import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { SolvixMark } from "@/components/brand/solvix-mark";
import { loginAddress, PATH_HEADER, studentSideAccess } from "@/lib/security/login";

import { currentUser } from "../_server/accounts";
import styles from "./student.module.css";

/**
 * The Student side's frame (TRD, Architecture). Every page in it needs a login: the session is
 * checked here, on the server, and a visitor without one goes to log in and comes back (story 9).
 * An Admin goes to the admin area: Students and Admins never share a screen.
 * The navigation, Tier badge, bell, theme switch and Help button come with ticket 09.
 */
export default async function StudentLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  const access = studentSideAccess(await currentUser());
  if (access === "log-in") redirect(loginAddress((await headers()).get(PATH_HEADER) ?? "/"));
  if (access === "admin-area") redirect("/admin");
  return (
    <div data-frame="student" className={styles["frame"]}>
      <header className={styles["top"]}>
        <SolvixMark />
      </header>
      <main className={styles["main"]}>{children}</main>
    </div>
  );
}
