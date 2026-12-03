"use client";

import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useShownTheme } from "@/components/theme/theme-switch";
import { logOut } from "../../../(auth)/actions";
import styles from "./settings.module.css";

/** "Dark is on" or "Light is on", in step with the switch beside it (story 22). */
export function ThemeWords(): ReactNode {
  const theme = useShownTheme();
  return <span className={styles["muted"]}>{theme === "dark" ? "Dark" : "Light"} is on</span>;
}

/** Account › Log out (story 24): the same log-out as the profile menu. */
export function LogOutButton({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  const [, send, pending] = useActionState(logOut, null);
  return (
    <form action={send}>
      <Button type="submit" variant="ghost" small disabled={pending}>
        {children}
        {pending ? "Logging out…" : "Log out"}
      </Button>
    </form>
  );
}
