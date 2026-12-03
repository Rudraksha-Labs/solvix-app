import type { Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { loginAddress, PATH_HEADER, studentSideAccess } from "@/lib/security/login";

import { currentUser } from "../_server/accounts";

/**
 * In a running test the phone's keyboard makes the page shorter instead of covering it, so the
 * strip stays above the keyboard and a gap being typed into stays in view (ticket 21).
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

/**
 * The frame of a running test (ticket 19; stories 81 and 82; design system 10.10): the Student
 * side's login check, and nothing else around the page: no navigation, no bell, no Help button
 * and no credit line. A visitor goes to log in and comes back; an Admin goes to the admin area.
 */
export default async function TestLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  const user = await currentUser();
  const access = studentSideAccess(user);
  if (access === "log-in") redirect(loginAddress((await headers()).get(PATH_HEADER) ?? "/"));
  if (access === "admin-area") redirect("/admin");
  return children;
}
