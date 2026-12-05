"use client";

import { List } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";

import { PROGRESS } from "../_parts/words";
import styles from "./charts.module.css";

/**
 * A Progress chart's card (design system 10.21; story 146): its title, a lead, the legend, the
 * chart drawn at its box's real width or its table, the sentence saying what it shows, and the
 * "Show as a table" switch. A point's words show on hover, press and keyboard focus. On a narrow
 * phone the chart keeps its shape and scrolls in its own box.
 */

/** What a point or bar needs to show its words on hover, press and focus. */
export type PointProps = {
  readonly tabIndex: 0;
  readonly role: "img";
  readonly "aria-label": string;
  readonly onFocus: (event: SyntheticEvent<SVGGElement>) => void;
  readonly onPointerEnter: (event: SyntheticEvent<SVGGElement>) => void;
  readonly onClick: (event: SyntheticEvent<SVGGElement>) => void;
  readonly onBlur: () => void;
};

export type Tip = { readonly text: string; readonly left: number; readonly top: number };

/** The box's width, measured as it changes; the fallback until it is measured. */
export function useBoxWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const box = ref.current;
    if (box === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}

const TIP_GAP = 8;

function tipAt(text: string, point: Element, wrap: HTMLElement | null): Tip {
  const at = point.getBoundingClientRect();
  const box = wrap?.getBoundingClientRect();
  return {
    text,
    left: at.left + at.width / 2 - (box?.left ?? 0),
    top: Math.max(0, at.top - (box?.top ?? 0) - TIP_GAP),
  };
}

function usePoints(wrap: RefObject<HTMLDivElement | null>) {
  const [tip, setTip] = useState<Tip | null>(null);
  const pointProps = (text: string): PointProps => {
    const show = (event: SyntheticEvent<SVGGElement>) => {
      setTip(tipAt(text, event.currentTarget, wrap.current));
    };
    return {
      ...{ tabIndex: 0, role: "img", "aria-label": text },
      ...{ onFocus: show, onPointerEnter: show, onClick: show },
      onBlur: () => {
        setTip(null);
      },
    };
  };
  return {
    tip,
    pointProps,
    hide: () => {
      setTip(null);
    },
  };
}

export type ChartCardProps = {
  readonly id: string;
  readonly title: string;
  readonly lead?: string;
  readonly legend?: ReactNode;
  readonly summary: string;
  readonly table: ReactNode;
  /** The chart's least width; a narrower box scrolls. */
  readonly minWidth: number;
  readonly span?: boolean;
  readonly draw: (width: number, pointProps: (text: string) => PointProps) => ReactNode;
};

/** The chart at its box's width, and a point's words over it; hidden while the table shows. */
function ChartBody({
  props,
  hidden,
}: Readonly<{ props: ChartCardProps; hidden: boolean }>): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const width = Math.max(props.minWidth, useBoxWidth(box, props.minWidth));
  const points = usePoints(wrap);
  return (
    <div className={styles["wrap"]} ref={wrap} hidden={hidden} onPointerLeave={points.hide}>
      <div className={styles["box"]} ref={box} tabIndex={0} aria-label={`${props.title}: chart`}>
        {props.draw(width, points.pointProps)}
      </div>
      {points.tip === null ? null : (
        <div
          className={styles["tip"]}
          role="status"
          style={{ left: points.tip.left, top: points.tip.top }}
        >
          {points.tip.text}
        </div>
      )}
    </div>
  );
}

export function ChartCard(props: ChartCardProps): ReactNode {
  const [asTable, setAsTable] = useState(false);
  const headingId = useId();
  return (
    <section
      className={`${styles["card"] ?? ""} enter`}
      data-span={props.span === true ? "" : undefined}
      aria-labelledby={headingId}
    >
      <div className={styles["cardHead"]}>
        <h2 id={headingId}>{props.title}</h2>
        <TableSwitch
          asTable={asTable}
          toggle={() => {
            setAsTable(!asTable);
          }}
        />
      </div>
      {props.lead === undefined ? null : <p className={styles["lead"]}>{props.lead}</p>}
      {props.legend === undefined ? null : <div className={styles["legend"]}>{props.legend}</div>}
      <ChartBody props={props} hidden={asTable} />
      {asTable ? props.table : null}
      <p className={styles["summary"]}>{props.summary}</p>
    </section>
  );
}

export function TableSwitch({
  asTable,
  toggle,
}: Readonly<{ asTable: boolean; toggle: () => void }>): ReactNode {
  return (
    <button type="button" className={styles["tbtn"]} aria-pressed={asTable} onClick={toggle}>
      <List aria-hidden="true" strokeWidth={2.4} />
      {asTable ? PROGRESS.asChart : PROGRESS.asTable}
    </button>
  );
}
