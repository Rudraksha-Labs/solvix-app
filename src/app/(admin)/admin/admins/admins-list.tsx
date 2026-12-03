"use client";

import { CircleCheck, CircleSlash, Clock, Lock, Mail } from "lucide-react";
import type { ReactNode } from "react";

import type { AdminListItem } from "@/modules/accounts";

import styles from "./admins.module.css";
import { CancelInvite, Deactivate, Reactivate, SendAgain } from "./row-actions";
import { blockedWords, stateWords, type StateKind } from "./words";

const STATE_ICONS: Readonly<Record<StateKind, typeof CircleCheck>> = {
  ok: CircleCheck,
  wait: Clock,
  off: CircleSlash,
};

/** A state as the admin status pill (design system 10.12): a word and an icon, never colour alone. */
function StatePill({ item }: Readonly<{ item: AdminListItem }>): ReactNode {
  const { text, kind } = stateWords(item.state);
  const Icon = STATE_ICONS[kind];
  return (
    <span className={styles["state"]} data-kind={kind}>
      <Icon aria-hidden="true" strokeWidth={2.4} />
      {text}
    </span>
  );
}

function ActiveActions({ item }: Readonly<{ item: AdminListItem }>): ReactNode {
  const why = blockedWords(item.deactivateBlocked);
  const whyId = `why-${item.id}`;
  return (
    <>
      <Deactivate
        item={item}
        disabled={why !== null}
        describedBy={why === null ? undefined : whyId}
      />
      {why === null ? null : (
        <span id={whyId} className={styles["why"]}>
          <Lock aria-hidden="true" strokeWidth={2.4} />
          {why}
        </span>
      )}
    </>
  );
}

function Actions({ item }: Readonly<{ item: AdminListItem }>): ReactNode {
  if (item.state === "invited")
    return (
      <>
        <SendAgain item={item} />
        <CancelInvite item={item} />
      </>
    );
  if (item.state === "active") return <ActiveActions item={item} />;
  return <Reactivate item={item} />;
}

function Row({ item }: Readonly<{ item: AdminListItem }>): ReactNode {
  return (
    <li className={styles["row"]}>
      <span className={styles["avatar"]} aria-hidden="true">
        {item.name === null ? <Mail strokeWidth={2.2} /> : item.name.slice(0, 1).toUpperCase()}
      </span>
      <div className={styles["who"]}>
        <b>
          {item.name ?? "Not joined yet"}
          {item.you ? <span className={styles["you"]}>You</span> : null}
        </b>
        <span className={styles["email"]}>{item.email}</span>
      </div>
      <StatePill item={item} />
      <div className={styles["acts"]}>
        <Actions item={item} />
      </div>
    </li>
  );
}

/** Every Admin and invite (stories 176 and 177; prototype: Admins), one plain row each. */
export function AdminsList({ admins }: Readonly<{ admins: readonly AdminListItem[] }>): ReactNode {
  return (
    <section className={styles["card"]} aria-label="Admins and invites">
      <ul className={styles["list"]}>
        {admins.map((item) => (
          <Row key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}
