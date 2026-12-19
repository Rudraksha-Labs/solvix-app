"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  changeGroupFields,
  letterAt,
  textWithNumbers,
  textWithOwnGaps,
  WORK_LIMITS,
  type GroupAt,
  type GroupRange,
  type WorkGroup,
} from "@/lib/test-form";

import { IconButton, Select } from "./bits";
import { useForm } from "./form-context";
import styles from "./form.module.css";

/**
 * The parts of the Question Types brought forward (decision 204; tickets 05 to 07): how many
 * options a Multiple Choice question picks, a gap group's word list, a table's cells and a flow
 * chart's steps. A gap is typed as the Test numbers it, `{7}`; the work keeps the group's own
 * `{#k}`, so groups can move without rewriting it. Every field is named for a screen reader.
 */

type PartProps = { readonly at: GroupAt; readonly group: WorkGroup; readonly range: GroupRange };

const CHOOSE = [
  ["1", "One option"],
  ["2", "Two options"],
  ["3", "Three options"],
] as const;

/** Multiple Choice: how many options each question picks (README 7.3). */
export function ChooseCount({ at, group }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  return (
    <Select
      label="Each question picks"
      hint="Two or three for a “choose TWO letters” question; it uses that many numbers."
      value={String(group.choose)}
      choices={CHOOSE}
      onChoose={(chosen) => {
        const choose = Number(chosen);
        edit((now) => changeGroupFields(now, at, { choose }));
      }}
    />
  );
}

type ListProps = {
  readonly name: string;
  readonly items: readonly string[];
  readonly most: number;
  readonly letters: boolean;
  readonly onChange: (items: string[]) => void;
};

function TextRow({
  name,
  items,
  letters,
  onChange,
  index,
}: Readonly<ListProps & { index: number }>) {
  const mark = letters ? letterAt(index) : String(index + 1);
  const label = `${name} ${mark}`;
  return (
    <div className={styles["row"]}>
      <b className={styles["letter"]} aria-hidden="true">
        {mark}
      </b>
      <input
        className={styles["input"]}
        aria-label={label}
        autoComplete="off"
        value={items[index] ?? ""}
        onChange={(event) => {
          const typed = event.target.value;
          onChange(items.map((one, at) => (at === index ? typed : one)));
        }}
      />
      <IconButton
        icon="cross"
        label={`Remove ${label.toLowerCase()}`}
        danger
        onClick={() => {
          onChange(items.filter((_, at) => at !== index));
        }}
      />
    </div>
  );
}

/** A list of short texts, each in its own field, with a way to add and remove one. */
function TextList(props: Readonly<ListProps>): ReactNode {
  const { name, items, most, onChange } = props;
  return (
    <>
      {items.map((_, index) => (
        <TextRow key={index} {...props} index={index} />
      ))}
      {items.length < most ? (
        <Button
          variant="ghost"
          small
          className={styles["add"]}
          onClick={() => {
            onChange([...items, ""]);
          }}
        >
          <Plus aria-hidden="true" />
          Add a {name.toLowerCase()}
        </Button>
      ) : null}
    </>
  );
}

/** A gap group's word list (README 7.8 to 7.12): the Student chooses each answer's letter. */
export function WordListEditor({ at, group }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>
        Word list <span className={styles["hint"]}>(optional: then each answer is a letter)</span>
      </legend>
      <TextList
        name="Word"
        items={group.wordList}
        most={WORK_LIMITS.list}
        letters
        onChange={(wordList) => {
          edit((now) => changeGroupFields(now, at, { wordList }));
        }}
      />
    </fieldset>
  );
}

/** A flow chart's steps (README 7.11), each with its gaps typed as `{7}`. */
export function StepsEditor({ at, group, range }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  return (
    <fieldset className={styles["choices"]}>
      <legend>
        Steps, in order{" "}
        <span className={styles["hint"]}>
          Type {`{${String(range.from)}}`} where gap {range.from} goes.
        </span>
      </legend>
      <TextList
        name="Step"
        items={group.steps.map((step) => textWithNumbers(step, range.from))}
        most={WORK_LIMITS.steps}
        letters={false}
        onChange={(steps) => {
          const own = steps.map((step) => textWithOwnGaps(step, range.from));
          edit((now) => changeGroupFields(now, at, { steps: own }));
        }}
      />
    </fieldset>
  );
}

type Table = WorkGroup["table"];

/** The table with one cell changed: row -1 is the head. */
function withCell(table: Table, row: number, column: number, text: string): Table {
  const change = (cells: readonly string[]): string[] =>
    cells.map((cell, at) => (at === column ? text : cell));
  return row < 0
    ? { head: change(table.head), rows: table.rows.map((cells) => [...cells]) }
    : {
        head: [...table.head],
        rows: table.rows.map((cells, at) => (at === row ? change(cells) : [...cells])),
      };
}

function Cell({
  row,
  column,
  value,
  onText,
}: Readonly<{ row: number; column: number; value: string; onText: (text: string) => void }>) {
  const where =
    row < 0
      ? `Column ${String(column + 1)} title`
      : `Row ${String(row + 1)}, column ${String(column + 1)}`;
  return (
    <input
      className={styles["input"]}
      aria-label={where}
      autoComplete="off"
      value={value}
      onChange={(event) => {
        onText(event.target.value);
      }}
    />
  );
}

const withRow = ({ head, rows }: Table): Table => ({
  head: [...head],
  rows: [...rows.map((row) => [...row]), head.map(() => "")],
});

const withColumn = ({ head, rows }: Table): Table => ({
  head: [...head, ""],
  rows: rows.map((row) => [...row, ""]),
});

const withoutLastRow = ({ head, rows }: Table): Table => ({
  head: [...head],
  rows: rows.slice(0, -1).map((row) => [...row]),
});

function TableButtons({ at, group }: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  const { head, rows } = group.table;
  const set = (change: (table: Table) => Table): void => {
    edit((now) => changeGroupFields(now, at, { table: change(group.table) }));
  };
  const buttons = [
    ["Add a row", withRow, rows.length >= WORK_LIMITS.rows],
    ["Add a column", withColumn, head.length >= WORK_LIMITS.columns],
    ["Remove the last row", withoutLastRow, rows.length <= 1],
  ] as const;
  return (
    <div className={styles["addAnswer"]}>
      {buttons.map(([words, change, off]) => (
        <Button
          key={words}
          variant="ghost"
          small
          disabled={off}
          onClick={() => {
            set(change);
          }}
        >
          {words}
        </Button>
      ))}
    </div>
  );
}

/** A table (README 7.10): column titles, then rows of cells, gaps typed as `{7}`. */
export function TableEditor(props: Readonly<PartProps>): ReactNode {
  const { edit } = useForm();
  const { at, group, range } = props;
  const change = (row: number, column: number, text: string): void => {
    const table = withCell(group.table, row, column, textWithOwnGaps(text, range.from));
    edit((now) => changeGroupFields(now, at, { table }));
  };
  return (
    <fieldset className={styles["choices"]}>
      <legend>
        The table{" "}
        <span className={styles["hint"]}>
          Type {`{${String(range.from)}}`} in a cell where gap {range.from} goes.
        </span>
      </legend>
      <div className={styles["tableEdit"]}>
        {[group.table.head, ...group.table.rows].map((cells, place) => (
          <div key={place} className={styles["tableRow"]} data-head={place === 0 ? "" : undefined}>
            {cells.map((cell, column) => (
              <Cell
                key={column}
                row={place - 1}
                column={column}
                value={textWithNumbers(cell, range.from)}
                onText={(text) => {
                  change(place - 1, column, text);
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <TableButtons {...props} />
    </fieldset>
  );
}
