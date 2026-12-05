import { Lock, Triangle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { ComingSoon } from "@/components/ui/coming-soon";
import { bandText } from "@/lib/forms/band-tables";
import { staggerStyle } from "@/lib/motion";

import { MODULE_NAMES } from "../tests/_words/test-words";
import styles from "./home.module.css";
import type { TileView } from "./view";
import { changeWords, HOME, lastKindWords } from "./words";

/**
 * "Your Modules" (stories 37 and 38; decision 121; prototype: Home `.mods`): a tile for each
 * Module with its latest Result, which opens the Tests page filtered to that Module. A Band Score
 * is labelled an estimate (DS-7); a change is told by an arrow and words, never colour alone.
 * Speaking is "Coming soon".
 */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function Change({ change }: Readonly<{ change: number | null }>): ReactNode {
  return (
    <span className={styles["chg"]}>
      {change === null || change === 0 ? null : (
        <Triangle {...ICON} data-down={change < 0 ? "" : undefined} className={styles["arrow"]} />
      )}
      {changeWords(change)}
    </span>
  );
}

function FigureBody({ tile }: Readonly<{ tile: Extract<TileView, { state: "figure" }> }>) {
  const { figure } = tile;
  return (
    <span className={styles["body"]}>
      <span className={styles["score"]}>
        {figure === null ? HOME.taken : `${String(figure.right)} of ${String(figure.total)}`}
      </span>
      <span className={styles["chg"]}>{lastKindWords(tile.kind)}</span>
      {tile.bandWith === null ? null : (
        <span className={styles["chg"]}>
          <Lock {...ICON} />
          Band Score with {tile.bandWith}
        </span>
      )}
    </span>
  );
}

function TileBody({ tile }: Readonly<{ tile: TileView }>): ReactNode {
  if (tile.state === "new")
    return (
      <span className={styles["body"]}>
        <span className={styles["none"]}>{HOME.notTried}</span>
        <span className={styles["chg"]}>{HOME.startExpress}</span>
      </span>
    );
  if (tile.state === "figure") return <FigureBody tile={tile} />;
  return (
    <span className={styles["body"]}>
      <span className={styles["band"]}>
        {bandText(tile.band)}
        <small>{HOME.estimate}</small>
      </span>
      <Change change={tile.change} />
    </span>
  );
}

function Tile({ tile, index }: Readonly<{ tile: TileView; index: number }>): ReactNode {
  const name = MODULE_NAMES[tile.module];
  return (
    <Link
      href={`/tests?module=${tile.module}`}
      className={`${styles["mod"] ?? ""} enter`}
      style={staggerStyle(index)}
      data-m={tile.module}
      data-lit=""
      aria-label={`${name}: open its Tests`}
    >
      <span className={styles["mh"]}>
        <ModuleGlyph module={tile.module} />
        {name}
      </span>
      <TileBody tile={tile} />
    </Link>
  );
}

export function ModuleTiles({
  tiles,
  first,
}: Readonly<{ tiles: readonly TileView[]; first: number }>): ReactNode {
  const anyBand = tiles.some((tile) => tile.state === "band");
  return (
    <section className={styles["row"]} aria-labelledby="h-mods">
      <div className={styles["sechead"]}>
        <h2 id="h-mods">{HOME.modules}</h2>
        {anyBand ? <span>{HOME.modulesBand}</span> : null}
      </div>
      <div className={styles["mods"]}>
        {tiles.map((tile, index) => (
          <Tile key={tile.module} tile={tile} index={first + index} />
        ))}
        <div
          className={`${styles["mod"] ?? ""} enter`}
          style={staggerStyle(first + tiles.length)}
          data-m="speaking"
          data-soon=""
        >
          <span className={styles["mh"]}>
            <ModuleGlyph module="speaking" />
            {MODULE_NAMES.speaking}
          </span>
          <span className={styles["soonline"]}>{HOME.speakingLine}</span>
          <ComingSoon />
        </div>
      </div>
    </section>
  );
}
