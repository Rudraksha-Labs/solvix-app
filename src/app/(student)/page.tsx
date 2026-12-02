import { MailCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { currentUser } from "../_server/accounts";
import { LogOutButton } from "./log-out-button";
import styles from "./home.module.css";

/** The first word of the name, as Home greets the Student ("Welcome, Sita"). */
function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

/**
 * Home, for now (ticket 06): greets the Student by name, asks an unconfirmed Student to confirm
 * before their first test (story 6), and logs out. Home itself is built in ticket 33, and log out
 * moves into the profile menu with ticket 09.
 */
export default async function HomePage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) return null;
  return (
    <div className={styles["home"]}>
      <div className={styles["hello"]}>
        <h1>Welcome, {firstName(user.name)}</h1>
        <p>Your board is empty for now. One short test will fill it.</p>
      </div>
      {user.confirmed ? null : (
        <p className={styles["confirm"]}>
          <MailCheck aria-hidden="true" strokeWidth={2.4} />
          <span>
            <span>Confirm your email before your first test.</span>
            <Link href="/confirm-email">Enter the code</Link>
          </span>
        </p>
      )}
      <LogOutButton />
    </div>
  );
}
