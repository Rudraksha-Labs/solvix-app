"use client";

import { useState, type ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";
import type { TypeRow } from "@/modules/progress";

import { criteriaSummary, percent, typesSummary } from "../_parts/summaries";
import { CRITERIA_NAMES, moduleName, typeName } from "../_parts/words";
import { TableSwitch } from "./chart-card";
import styles from "./charts.module.css";
import { DataTable } from "./data-table";
import { Fill } from "@/components/ui/fill";

/**
 * Question Types, weakest first, with their counts ("12 of 21"), and the four Writing Criteria
 * (story 144), each as meters or as a table.
 */

function TypeMeters({ rows }: Readonly<{ rows: readonly TypeRow[] }>): ReactNode {
  return (
    <ul className={styles["meters"]}>
      {rows.map((row, index) => (
        <li key={`${row.module}-${row.type}`} className={styles["meterRow"]} data-m={row.module}>
          <span>
            {typeName(row.type)} <span className={styles["tag"]}>{moduleName(row.module)}</span>
          </span>
          <span className={styles["count"]}>{`${String(row.right)} of ${String(row.total)}`}</span>
          <span
            className={styles["meter"]}
            role="img"
            aria-label={`${String(percent(row.right, row.total))} percent correct`}
          >
            <Fill share={row.total === 0 ? 0 : row.right / row.total} index={index} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TypesCard({ rows }: Readonly<{ rows: readonly TypeRow[] }>): ReactNode {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`${styles["card"] ?? ""} enter`} aria-labelledby="types-title">
      <div className={styles["cardHead"]}>
        <h2 id="types-title">Question Types, weakest first</h2>
        <TableSwitch
          asTable={asTable}
          toggle={() => {
            setAsTable(!asTable);
          }}
        />
      </div>
      {asTable ? (
        <DataTable
          caption="Question Types, weakest first"
          head={["Question Type", "Module", "Correct", "Percent"]}
          rows={rows.map((row) => [
            typeName(row.type),
            moduleName(row.module),
            `${String(row.right)} of ${String(row.total)}`,
            `${String(percent(row.right, row.total))}%`,
          ])}
        />
      ) : (
        <TypeMeters rows={rows} />
      )}
      <p className={styles["summary"]}>{typesSummary(rows)}</p>
    </section>
  );
}

function CriteriaMeters({ bands }: Readonly<{ bands: readonly number[] }>): ReactNode {
  return (
    <ul className={styles["meters"]} data-m="writing">
      {bands.map((band, index) => (
        <li key={CRITERIA_NAMES[index]} className={styles["critRow"]}>
          <b>{CRITERIA_NAMES[index]}</b>
          <span className={styles["bandn"]}>{bandText(band)}</span>
          <span
            className={styles["nine"]}
            role="img"
            aria-label={`Band ${bandText(band)} of 9, estimate`}
          >
            <Fill share={band / 9} index={index} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CriteriaCard({ bands }: Readonly<{ bands: readonly number[] }>): ReactNode {
  const [asTable, setAsTable] = useState(false);
  return (
    <section
      className={`${styles["card"] ?? ""} enter`}
      data-m="writing"
      aria-labelledby="criteria-title"
    >
      <div className={styles["cardHead"]}>
        <h2 id="criteria-title">Writing Criteria</h2>
        <TableSwitch
          asTable={asTable}
          toggle={() => {
            setAsTable(!asTable);
          }}
        />
      </div>
      {asTable ? (
        <DataTable
          caption="Writing Criteria"
          head={["Criterion", "Band (estimate)"]}
          rows={bands.map((band, index) => [CRITERIA_NAMES[index] ?? "", bandText(band)])}
        />
      ) : (
        <CriteriaMeters bands={bands} />
      )}
      <p className={styles["summary"]}>{criteriaSummary(bands)}</p>
    </section>
  );
}
