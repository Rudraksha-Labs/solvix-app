import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { loginAddress, PATH_HEADER, studentSideAccess } from "@/lib/security/login";
import { studentTier } from "@/modules/entitlements";

import { currentUser } from "../_server/accounts";
import { StudentFrame } from "./_components/student-frame";

/**
 * The Student side's frame (TRD, Architecture; ticket 09). Every page in it needs a login: the
 * session is checked here, on the server, and a visitor without one goes to log in and comes back
 * (story 9). An Admin goes to the admin area: Students and Admins never share a screen. The Tier
 * on the badge is decided here, on the server.
 */
export default async function StudentLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  const user = await currentUser();
  const access = studentSideAccess(user);
  if (access === "log-in" || user === null) {
    redirect(loginAddress((await headers()).get(PATH_HEADER) ?? "/"));
  }
  if (access === "admin-area") redirect("/admin");
  return (
    <StudentFrame
      student={{ name: user.name, email: user.email }}
      tier={await studentTier(getDatabase())}
    >
      {children}
    </StudentFrame>
  );
}
