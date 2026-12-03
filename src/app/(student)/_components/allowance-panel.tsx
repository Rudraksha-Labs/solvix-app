import type { ReactNode } from "react";

import { ComingSoon } from "@/components/ui/coming-soon";
import { MOCK_KIND_WORDS, type MockKind } from "@/lib/forms/settings";
import { staggerStyle } from "@/lib/motion";

import styles from "./allowance-panel.module.css";

/** One kind of mock as Entitlements answers it (whole numbers; nothing is unlimited). */
export type AllowanceLineShown = {
  readonly kind: MockKind;
  readonly total: number;
  readonly used: number;
  readonly left: number;
  readonly comesWith: string | null;
};

export type AllowanceShown = {
  /** When the count starts again, in words ("1 January"). */
  readonly restartsOn: string;
  readonly kinds: readonly AllowanceLineShown[];
};

/** Up to this many mocks show as coins; above it, one bar (design system 10.12). */
const MOST_COINS = 12;
/** The empty places shown for a kind the Student's Tier has none of. */
const EMPTY_PLACES = 6;

function labelOf(line: AllowanceLineShown): string {
  if (line.total > 0) return `${String(line.left)} of ${String(line.total)} left`;
  return line.comesWith === null ? "Not on any Tier yet" : `Comes with ${line.comesWith}`;
}

/** One coin a mock: what is left full, what is used an empty dashed place. */
function Coins({ line }: Readonly<{ line: AllowanceLineShown }>): ReactNode {
  const count = line.total === 0 ? EMPTY_PLACES : line.total;
  return Array.from({ length: count }, (_, index) => {
    const used = index >= line.left;
    return (
      <i
        key={index}
        data-coin={used ? "used" : "left"}
        className={used ? styles["coin"] : `${styles["coin"] ?? ""} coin-in`}
        style={staggerStyle(index)}
      />
    );
  });
}

/** Many mocks as one bar: the filled part is what is left, a faint line between single mocks. */
function Bar({ line }: Readonly<{ line: AllowanceLineShown }>): ReactNode {
  const width = (line.left / line.total) * 100;
  const between = Array.from({ length: Math.max(0, line.left - 1) }, (_, index) => {
    const x = ((index + 1) / line.total) * 100;
    return <line key={x} x1={x} x2={x} y1="0" y2="10" vectorEffect="non-scaling-stroke" />;
  });
  return (
    <span className={styles["bar"]}>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
        <rect data-left="" className="fill-in" x="0" y="0" width={width} height="10" />
        {between}
      </svg>
    </span>
  );
}

function Row({ line }: Readonly<{ line: AllowanceLineShown }>): ReactNode {
  const name = MOCK_KIND_WORDS[line.kind];
  const label = labelOf(line);
  return (
    <div className={styles["row"]} data-kind={line.kind}>
      <div className={styles["words"]}>
        <b>
          {name}
          {line.kind === "full" ? <ComingSoon /> : null}
        </b>
        <span>{label}</span>
      </div>
      <div className={styles["tokens"]} role="img" aria-label={`${name}: ${label}`}>
        {line.total > MOST_COINS ? <Bar line={line} /> : <Coins line={line} />}
      </div>
    </div>
  );
}

/**
 * The Monthly Allowance on Home (story 34; design system 10.12 `.allow`; prototype: Home): what
 * is left of each kind of mock this month and when the count starts again, as Entitlements
 * decided it on the server. Express Mocks are round coins; Module and Full Mocks square ones.
 */
export function AllowancePanel({ allowance }: Readonly<{ allowance: AllowanceShown }>): ReactNode {
  return (
    <section className={styles["allow"]} aria-labelledby="h-allow">
      <div className={styles["head"]}>
        <h2 id="h-allow">Monthly Allowance</h2>
        <p>Each mock you start uses one. The count starts again on {allowance.restartsOn}.</p>
      </div>
      <div className={styles["rows"]}>
        {allowance.kinds.map((line) => (
          <Row key={line.kind} line={line} />
        ))}
      </div>
    </section>
  );
}
