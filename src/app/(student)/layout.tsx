import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { loginAddress, PATH_HEADER, studentSideAccess } from "@/lib/security/login";
import { partnerCodeAskDue } from "@/modules/accounts";
import { studentTier } from "@/modules/entitlements";
import { latestNotifications, unreadCount } from "@/modules/notifications";

import { currentUser } from "../_server/accounts";
import { trialOffer } from "../_server/consultancies";
import { partnerCodeAskShown, sendMyPartnerCode } from "./_partner-code/actions";
import { PartnerCodeAsk } from "./_partner-code/partner-code-ask";
import { showNotification, type ShownNotification } from "./_components/shown-notification";
import { StudentFrame } from "./_components/student-frame";

/** How many notifications the bell's panel shows (story 48: "the latest few"). */
const BELL_LATEST = 5;

/** The bell's unread count and its latest few, for this Student only. */
async function bellFor(
  studentId: string,
): Promise<{ unread: number; latest: readonly ShownNotification[] }> {
  const db = getDatabase();
  const [unread, latest] = await Promise.all([
    unreadCount(db, studentId),
    latestNotifications(db, studentId, BELL_LATEST),
  ]);
  const now = new Date();
  return { unread, latest: latest.map((item) => showNotification(item, now)) };
}

/** The Partner Code pop-up, on a new Student's first arrival only (story 3, decision 120). */
async function partnerCodeAsk(studentId: string): Promise<ReactNode> {
  if (!(await partnerCodeAskDue(getDatabase(), studentId))) return null;
  return (
    <PartnerCodeAsk
      offer={await trialOffer(studentId)}
      send={sendMyPartnerCode}
      shown={partnerCodeAskShown}
    />
  );
}

/**
 * The Student side's frame (TRD, Architecture; ticket 09). Every page in it needs a login: the
 * session is checked here, on the server, and a visitor without one goes to log in and comes back
 * (story 9). An Admin goes to the admin area: Students and Admins never share a screen. The Tier
 * on the badge (with the Trial mark during a Trial, ticket 14), the bell's unread count and its
 * latest few are decided here, on the server, and whether a new Student is asked for a Partner Code (ticket 13).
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
  const [tier, bell, ask] = await Promise.all([
    studentTier(getDatabase(), user.id),
    bellFor(user.id),
    partnerCodeAsk(user.id),
  ]);
  return (
    <StudentFrame
      student={{ name: user.name, email: user.email }}
      tier={{ name: tier.name, rank: tier.rank, trial: tier.trial }}
      bell={bell}
    >
      {children}
      {ask}
    </StudentFrame>
  );
}
