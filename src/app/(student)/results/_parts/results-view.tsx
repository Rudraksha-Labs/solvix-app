import { ArrowLeft, ArrowRight, Clock, FileText, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Stamp } from "@/components/brand/stamp";
import { ButtonLink } from "@/components/form/button";
import { bandText } from "@/lib/forms/band-tables";
import { stagger } from "@/lib/motion";
import type { TestKind } from "@/lib/test-format";
import type { ListFigure, ResultRow, ResultsPage } from "@/modules/results";

import { ModuleFilters } from "../../tests/_parts/filters";
import { KIND_PLURALS, MODULE_NAMES } from "../../tests/_words/test-words";
import tests from "../../tests/tests.module.css";
import styles from "./results.module.css";
import { boxPageHref, totalOf, type ResultsView as View } from "./view";
import { countWords, figureWords, noneInBoxWords, pageWords, RESULTS, subWords } from "./words";

/**
 * The Results page (ticket 34; stories 137, 139 and 270; decision 131; prototype: Results): the
 * introduction, the Module filters, how many Results, then two boxes, Express Mocks and Module
 * Mocks, side by side on a wide screen and stacked on a phone, each newest first, a page at a
 * time. Every row opens its own Result. It only shows what the server decided.
 */

const ICON = { "aria-hidden": true, strokeWidth: 2.6 } as const;

function Figure({ row }: Readonly<{ row: ResultRow }>): ReactNode {
  const figure: ListFigure = row.figure;
  if (figure.kind === "band")
    return (
      <span className={styles["stampWrap"]}>
        <Stamp value={bandText(figure.band)} label={RESULTS.estimate} module={row.module} small />
      </span>
    );
  if (figure.kind === "score")
    return <span className={styles["score"]}>{figureWords(figure)}</span>;
  const late = figure.kind === "marking" && figure.state === "delayed";
  const Mark = figure.kind === "model-answer" ? FileText : late ? TriangleAlert : Clock;
  return (
    <span className={tests["tag"]} data-tag={late ? "warn" : "m"}>
      <Mark {...ICON} />
      {figureWords(figure)}
    </span>
  );
}

function Row({
  row,
  now,
  index,
}: Readonly<{ row: ResultRow; now: Date; index: number }>): ReactNode {
  return (
    <li className="enter" {...stagger(index)}>
      <Link className={styles["row"]} data-m={row.module} href={`/results/${row.attemptId}`}>
        <span className={tests["chip"]} data-m={row.module}>
          <ModuleGlyph module={row.module} />
        </span>
        <span className={styles["text"]}>
          <span className={styles["title"]}>{row.title}</span>
          <span className={styles["sub"]}>
            <span className={styles["module"]} data-m={row.module}>
              {MODULE_NAMES[row.module]}
            </span>
            {` · ${subWords(row, now)}`}
          </span>
        </span>
        <Figure row={row} />
      </Link>
    </li>
  );
}

function Pager({ view, kind }: Readonly<{ view: View; kind: TestKind }>): ReactNode {
  const { page, pages } = view.boxes[kind];
  if (pages <= 1) return null;
  return (
    <nav className={styles["pager"]} aria-label={`${KIND_PLURALS[kind]}, pages`}>
      {page > 1 ? (
        <Link href={boxPageHref(view, kind, page - 1)} scroll={false}>
          <ArrowLeft {...ICON} />
          {RESULTS.newer}
        </Link>
      ) : (
        <span />
      )}
      <span className={styles["pageof"]}>{pageWords(page, pages)}</span>
      {page < pages ? (
        <Link href={boxPageHref(view, kind, page + 1)} scroll={false}>
          {RESULTS.older}
          <ArrowRight {...ICON} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

function Box({ view, kind }: Readonly<{ view: View; kind: TestKind }>): ReactNode {
  const box: ResultsPage = view.boxes[kind];
  const id = `results-${kind}`;
  return (
    <section className={tests["tgroup"]} aria-labelledby={id}>
      <h2 id={id} className={tests["tgrouph"]}>
        {KIND_PLURALS[kind]} <span>{box.total}</span>
      </h2>
      {box.rows.length === 0 ? (
        <p className={tests["empty"]}>{noneInBoxWords(kind, view.filter)}</p>
      ) : (
        <ol className={styles["list"]} aria-label={`${KIND_PLURALS[kind]}, newest first`}>
          {box.rows.map((row, index) => (
            <Row key={row.attemptId} row={row} now={view.now} index={index} />
          ))}
        </ol>
      )}
      <Pager view={view} kind={kind} />
    </section>
  );
}

function NoneYet(): ReactNode {
  return (
    <section className={`${styles["none"] ?? ""} enter`} aria-labelledby="none-title">
      <span className={styles["shapes"]} aria-hidden="true">
        {(["reading", "listening", "writing"] as const).map((module) => (
          <span key={module} className={tests["chip"]} data-m={module}>
            <ModuleGlyph module={module} />
          </span>
        ))}
      </span>
      <h2 id="none-title">{RESULTS.noneTitle}</h2>
      <p>{RESULTS.noneText}</p>
      <ButtonLink href="/tests">
        {RESULTS.noneLink}
        <ArrowRight {...ICON} />
      </ButtonLink>
    </section>
  );
}

export function ResultsView({ view }: Readonly<{ view: View }>): ReactNode {
  const total = totalOf(view);
  const nothing = total === 0 && view.filter === "all";
  return (
    <div className={tests["tests"]}>
      <header className={`${tests["head"] ?? ""} enter`}>
        <h1 id="page-title">{RESULTS.title}</h1>
        <p>{RESULTS.intro}</p>
      </header>
      {nothing ? (
        <NoneYet />
      ) : (
        <div className={styles["body"]}>
          <ModuleFilters filter={view.filter} base="/results" label={RESULTS.filters} />
          <p className={styles["count"]} role="status">
            {countWords(total, view.filter)}
          </p>
          <div className={styles["boxes"]}>
            <Box view={view} kind="express" />
            <Box view={view} kind="module" />
          </div>
        </div>
      )}
    </div>
  );
}
