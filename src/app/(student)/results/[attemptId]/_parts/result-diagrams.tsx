import type { ReactNode } from "react";

import { Diagram } from "@/components/test/diagram";
import type { ResultDiagram } from "@/modules/attempts";

import { RESULT } from "../words";
import styles from "./result.module.css";

/**
 * A Test's diagrams on its Result (ticket 09; story 73), above the answers, so a label's answer
 * can be read against the picture again. Each is named by the questions it labels and described
 * by its instruction; one that cannot be had says so, with "Try again".
 */
export function ResultDiagrams({
  diagrams,
}: Readonly<{ diagrams: readonly ResultDiagram[] }>): ReactNode {
  if (diagrams.length === 0) return null;
  return diagrams.map((diagram) => (
    <section
      key={diagram.numbers.join()}
      className={styles["card"]}
      aria-label={RESULT.diagram(diagram.numbers)}
    >
      <h2>{RESULT.diagram(diagram.numbers)}</h2>
      <Diagram src={diagram.image} alt={diagram.instruction} />
    </section>
  ));
}
