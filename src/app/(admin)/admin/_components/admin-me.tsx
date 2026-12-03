"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { useActionState, useRef, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useClosingMenu } from "@/components/nav/use-closing-menu";

import { logOut } from "../../../(auth)/actions";
import styles from "./admin-frame.module.css";

/**
 * The Admin's own menu at the top right (story 175; design system 13.1): initials in an ink
 * circle and the name; open, the name, email, "Admin" and Log out. Closes on Escape and on a
 * press outside.
 */
export function AdminMe({ name, email }: Readonly<{ name: string; email: string }>): ReactNode {
  const box = useRef<HTMLDetailsElement>(null);
  const [, send, pending] = useActionState(logOut, null);
  useClosingMenu(box);
  return (
    <details className={styles["me"]} ref={box}>
      <summary aria-label={`${name}: account menu`}>
        <i className={styles["avatar"]} aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </i>
        <span className={styles["myname"]}>{name}</span>
        <ChevronDown aria-hidden="true" strokeWidth={2.2} />
      </summary>
      <div className={styles["pop"]}>
        <b>{name}</b>
        <span className={styles["muted"]}>{email}</span>
        <span className={styles["muted"]}>Admin</span>
        <form action={send}>
          <Button type="submit" variant="ghost" wide disabled={pending}>
            <LogOut aria-hidden="true" strokeWidth={2.4} />
            {pending ? "Logging out…" : "Log out"}
          </Button>
        </form>
      </div>
    </details>
  );
}
