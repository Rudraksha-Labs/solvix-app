"use client";

import { Landmark, QrCode } from "lucide-react";
import type { ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";
import { logoSaysName, PROVIDERS, type ProviderId } from "@/lib/forms/payment-methods";

import styles from "./payment-mark.module.css";

/**
 * A Payment Method's mark (Payment Methods work, decision 239; prototype: the tiles, the logo
 * buttons and the Admin's cards): its payment app's official logo on a white badge, the same in
 * light and dark, or a plain icon for an app with none. The name follows as text, except where
 * the logo already says it; the logo then names the method for a screen reader.
 */
export function PaymentMark({
  provider,
  name,
  size = "md",
  showName = true,
}: Readonly<{
  provider: ProviderId;
  name: string;
  size?: "sm" | "md" | "tile";
  /** False where the name is said elsewhere (a logo button named by its label). */
  showName?: boolean;
}>): ReactNode {
  const { logo, icon } = PROVIDERS[provider];
  const said = logoSaysName({ provider, name });
  const Icon = icon === "bank" ? Landmark : QrCode;
  return (
    <span className={styles["mark"]} data-size={size}>
      {logo === null ? (
        <span className={styles["plain"]} aria-hidden="true">
          <Icon strokeWidth={2.2} />
        </span>
      ) : (
        <span className={styles["badge"]}>
          <BrowserImage
            src={logo.src}
            width={logo.width}
            height={logo.height}
            alt={said && showName ? PROVIDERS[provider].label : ""}
            className={styles["logo"]}
            unoptimized
          />
        </span>
      )}
      {showName && !said ? <span className={styles["name"]}>{name}</span> : null}
    </span>
  );
}
