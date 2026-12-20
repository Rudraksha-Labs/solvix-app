"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

import { PaymentPopup } from "@/components/payment/payment-popup";
import { PaymentMark } from "@/components/ui/payment-mark";
import type { PaymentShown } from "@/lib/forms/payment-methods";

import styles from "./request.module.css";

/**
 * How to pay (stories 155 and 237; Payment Methods work, tickets 01 and 03; decisions 240 and
 * 241; prototype: the Student page): the Admin's short message, one large tile for each Payment
 * Method (its logo in a slot of one width, its name, "Scan the QR code to pay"), then the price
 * line filled in on the server, or no line when the Admin left it empty. A tile opens the payment
 * pop-up at its method. With no Payment Method, the Student is told to ask Solvix first; the
 * short message still shows (spec, Further Notes: today's text stays as the short message). All
 * plain text (DS-23).
 */

function Tiles({
  methods,
  open,
}: Readonly<{ methods: readonly PaymentShown[]; open: (index: number) => void }>): ReactNode {
  return (
    <div className={styles["tiles"]} role="group" aria-label="Ways to pay">
      {methods.map((method, index) => (
        <button
          key={method.id}
          type="button"
          className={styles["tile"]}
          aria-label={`Pay with ${method.name}: see its QR code`}
          onClick={() => {
            open(index);
          }}
        >
          <PaymentMark provider={method.provider} name={method.name} size="tile" showName={false} />
          <span className={styles["what"]}>
            <b>{method.name}</b>
            <small>Scan the QR code to pay</small>
          </span>
          <ChevronRight aria-hidden="true" strokeWidth={2.4} />
        </button>
      ))}
    </div>
  );
}

export function HowToPay({
  instructions,
  payLine,
  methods,
}: Readonly<{
  instructions: string;
  payLine: string;
  methods: readonly PaymentShown[];
}>): ReactNode {
  const [at, setAt] = useState<number | null>(null);
  return (
    <section className={styles["card"]} aria-labelledby="how-to-pay">
      <h2 id="how-to-pay">How to pay</h2>
      {instructions === "" ? null : <p className={styles["instructions"]}>{instructions}</p>}
      {methods.length === 0 ? (
        <p className={styles["instructions"]}>
          Solvix has not added a way to pay yet. Please ask Solvix before you pay.
        </p>
      ) : (
        <Tiles methods={methods} open={setAt} />
      )}
      {payLine === "" ? null : <p className={styles["muted"]}>{payLine}</p>}
      <PaymentPopup
        methods={methods}
        at={at}
        onAt={setAt}
        onClose={() => {
          setAt(null);
        }}
      />
    </section>
  );
}
