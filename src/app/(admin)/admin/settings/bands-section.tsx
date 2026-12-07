"use client";

import { useState, type ReactNode } from "react";

import { ModuleMark } from "@/components/brand/module-mark";
import { FieldError } from "@/components/form/text-field";
import {
  BAND_STEPS,
  BAND_TABLE_MODULES,
  bandTablesSetting,
  bandText,
  rangeWords,
  type BandTable,
  type BandTableModule,
  type BandTablesSetting,
} from "@/lib/forms/band-tables";

import { saveBandTables } from "./actions";
import { fieldProblem, NotSaved, SaveBar } from "./parts";
import styles from "./settings.module.css";
import { useSettingSave, type SettingSave } from "./use-setting-save";

/**
 * Settings › Band tables (story 243; prototype: Admin, Settings, Band tables): for Reading and
 * for Listening, the fewest correct answers out of 40 for each estimated Band Score. Each row's
 * correct answers and band can be changed; bands rise with the score, in half steps. A change
 * applies to Module Mocks started after it is saved; a Result keeps the table it was earned with.
 */

type DraftRow = { readonly from: string; readonly band: string };
type Draft = Readonly<Record<BandTableModule, readonly DraftRow[]>>;

const NAMES: Readonly<Record<BandTableModule, string>> = {
  reading: "Reading",
  listening: "Listening",
};

function draftOf(tables: BandTablesSetting): Draft {
  const rows = (table: BandTable) =>
    table.map((row) => ({ from: String(row.from), band: bandText(row.band) }));
  return { reading: rows(tables.reading), listening: rows(tables.listening) };
}

/** A typed number as the schema checks it: empty or not a number is refused there, with words. */
const typed = (text: string): number => (text.trim() === "" ? Number.NaN : Number(text));

/** The draft as the value the schema and the server take. */
export function bandTablesValue(draft: Draft): unknown {
  const rows = (table: readonly DraftRow[]) =>
    table.map((row) => ({ from: typed(row.from), band: typed(row.band) }));
  return { reading: rows(draft.reading), listening: rows(draft.listening) };
}

export function BandsSection({ tables }: Readonly<{ tables: BandTablesSetting }>): ReactNode {
  const [draft, setDraft] = useState(() => draftOf(tables));
  const saving = useSettingSave(saveBandTables, bandTablesSetting);
  return (
    <>
      <NotSaved saving={saving} />
      <p className={styles["muted"]} id="st-bands-h">
        The fewest correct answers out of 40 for each estimated Band Score. Fewer than the lowest
        row is a Band Score of 0. A change applies to Module Mocks started after it is saved.
      </p>
      <div className={styles["bands"]}>
        {BAND_TABLE_MODULES.map((module) => (
          <BandTableEditor
            key={module}
            module={module}
            rows={draft[module]}
            saving={saving}
            onChange={(rows) => {
              setDraft({ ...draft, [module]: rows });
            }}
          />
        ))}
      </div>
      <SaveBar saving={saving} label="Save the band tables" draft={bandTablesValue(draft)} />
    </>
  );
}

/** The correct answers a draft row covers, once the rows say it; empty while one is unclear. */
function rangeOf(rows: readonly DraftRow[], index: number): string {
  const table = rows.map((row) => ({ from: typed(row.from), band: 0 }));
  if (table.some((row) => !Number.isInteger(row.from))) return "";
  return `${rangeWords(table, index)} correct`;
}

type RowProblems = { readonly from: string | undefined; readonly band: string | undefined };

/** The reasons under one row's two fields. */
function rowProblems(saving: SettingSave, module: BandTableModule, index: number): RowProblems {
  const at = `${module}.${String(index)}`;
  return { from: saving.problem(`${at}.from`), band: saving.problem(`${at}.band`) };
}

const TABLE_HEAD = (
  <thead>
    <tr>
      <th scope="col">Band Score</th>
      <th scope="col">From correct answers</th>
    </tr>
  </thead>
);

type TableEditor = {
  module: BandTableModule;
  rows: readonly DraftRow[];
  saving: SettingSave;
  onChange: (rows: readonly DraftRow[]) => void;
};

function BandTableEditor(props: Readonly<TableEditor>): ReactNode {
  const { module, saving } = props;
  const whole = saving.problem(module);
  return (
    <div className={styles["bandTable"]}>
      <h3 className={styles["bandHead"]}>
        <ModuleMark module={module} />
        {NAMES[module]}
      </h3>
      {whole === undefined ? null : <p className={styles["err"]}>{whole}</p>}
      <div className={styles["tableBox"]}>
        <table className={`${styles["table"] ?? ""} ${styles["keep"] ?? ""}`}>
          <caption className={styles["hidden"]}>{`${NAMES[module]} band table`}</caption>
          {TABLE_HEAD}
          <BandRows {...props} />
        </table>
      </div>
    </div>
  );
}

function BandRows({ module, rows, saving, onChange }: Readonly<TableEditor>): ReactNode {
  return (
    <tbody>
      {rows.map((row, index) => (
        <BandRowEditor
          key={String(index)}
          id={`st-band-${module}-${String(index)}`}
          name={NAMES[module]}
          row={row}
          range={rangeOf(rows, index)}
          problems={rowProblems(saving, module, index)}
          onChange={(changed) => {
            onChange(rows.map((old, at) => (at === index ? changed : old)));
          }}
        />
      ))}
    </tbody>
  );
}

type RowEditor = {
  id: string;
  name: string;
  row: DraftRow;
  range: string;
  problems: RowProblems;
  onChange: (row: DraftRow) => void;
};

function BandSelect({ id, name, row, problems, onChange }: Readonly<RowEditor>): ReactNode {
  const bandId = `${id}-band`;
  return (
    <td>
      <select
        id={bandId}
        className={`${styles["inp"] ?? ""} ${styles["narrow"] ?? ""}`}
        aria-label={`${name}: Band Score of this row`}
        value={row.band}
        {...fieldProblem(bandId, problems.band)}
        onChange={(event) => {
          onChange({ ...row, band: event.currentTarget.value });
        }}
      >
        {BAND_STEPS.map((band) => (
          <option key={band} value={bandText(band)}>
            {bandText(band)}
          </option>
        ))}
      </select>
      <FieldError id={bandId} error={problems.band} />
    </td>
  );
}

function FromField({ id, name, row, range, problems, onChange }: Readonly<RowEditor>): ReactNode {
  const fromId = `${id}-from`;
  return (
    <td>
      <span className={styles["bandFrom"]}>
        <input
          id={fromId}
          className={`${styles["inp"] ?? ""} ${styles["narrow"] ?? ""}`}
          aria-label={`${name}: fewest correct answers for ${row.band}`}
          inputMode="numeric"
          autoComplete="off"
          value={row.from}
          {...fieldProblem(fromId, problems.from)}
          onChange={(event) => {
            onChange({ ...row, from: event.currentTarget.value });
          }}
        />
        <span className={styles["unit"]}>{range}</span>
      </span>
      <FieldError id={fromId} error={problems.from} />
    </td>
  );
}

function BandRowEditor(props: Readonly<RowEditor>): ReactNode {
  return (
    <tr>
      <BandSelect {...props} />
      <FromField {...props} />
    </tr>
  );
}
