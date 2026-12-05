"use client";

import { useRef, type ReactNode } from "react";

import { bandText } from "@/lib/forms/band-tables";

import { BandsSvg } from "./bands-chart";
import { useBoxWidth, type PointProps } from "./chart-card";
import styles from "./charts.module.css";

/** A new Student's empty chart of bands over time (story 148): the axis and the target only. */

const NO_POINT = (): PointProps => {
  throw new Error("an empty chart has no points");
};

export function GhostChart({ target }: Readonly<{ target: number | null }>): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const width = Math.max(340, useBoxWidth(box, 340));
  return (
    <section className={`${styles["card"] ?? ""} enter`} data-span="" aria-labelledby="ghost-title">
      <h2 id="ghost-title">Bands over time</h2>
      <div className={styles["box"]} ref={box}>
        <BandsSvg
          width={width}
          points={[]}
          target={target}
          pointProps={NO_POINT}
          ghost="Your first Module Mock puts the first point here"
        />
      </div>
      <p className={styles["summary"]}>
        {target === null
          ? "An empty chart for now: band 4 to 9 up the side."
          : `An empty chart for now: band 4 to 9 up the side, your target of ${bandText(target)} as the dashed line.`}
      </p>
    </section>
  );
}
