"use client";

import { LogOut, Settings, FileText } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useClosingMenu } from "@/components/nav/use-closing-menu";

import { logOut } from "../../(auth)/actions";
import styles from "./student-frame.module.css";

/** Up to two initials, from the first letters of the name's words ("Sita Gurung": "SG"). */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join("")
    .slice(0, 2);
}

/**
 * The profile mark at the top (story 44; design system 10.15): the Student's initials in an ink
 * circle, opening a small menu with their name and email, then Settings, My tickets and Log out.
 * Nothing about the Tier or the days left (decision 132). Closes on Escape and a press outside.
 */
export function ProfileMenu({ name, email }: Readonly<{ name: string; email: string }>): ReactNode {
  const box = useRef<HTMLDetailsElement>(null);
  const [, send, pending] = useActionState(logOut, null);
  useClosingMenu(box);
  return (
    <details className={styles["me"]} ref={box}>
      <summary aria-label={`Profile: ${name}`}>{initialsOf(name)}</summary>
      <div className={styles["pop"]}>
        <b className={styles["who"]}>{name}</b>
        <span className={styles["muted"]}>{email}</span>
        <div className={styles["acts"]}>
          <Link href="/settings" className={styles["act"]}>
            <Settings aria-hidden="true" strokeWidth={2.4} />
            Settings
          </Link>
          <Link href="/tickets" className={styles["act"]}>
            <FileText aria-hidden="true" strokeWidth={2.4} />
            My tickets
          </Link>
        </div>
        <form action={send}>
          <Button type="submit" variant="ghost" small wide disabled={pending}>
            <LogOut aria-hidden="true" strokeWidth={2.4} />
            {pending ? "Logging out…" : "Log out"}
          </Button>
        </form>
      </div>
    </details>
  );
}
