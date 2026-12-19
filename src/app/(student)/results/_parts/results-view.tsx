import { ArrowRight, Clock, FileText, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGlyph } from "@/components/brand/module-glyph";
import { Stamp } from "@/components/brand/stamp";
import { ButtonLink } from "@/components/form/button";
import { bandText } from "@/lib/forms/band-tables";
import { stagger } from "@/lib/motion";
import type { ListFigure, ResultRow } from "@/modules/results";

import { ShowAllDialog } from "@/components/show-all/show-all-dialog";

import { PendingArea, PendingSection } from "@/components/brand/link-pending";

import { ModuleFilters } from "../../tests/_parts/filters";
import type { PageModule } from "../../tests/_parts/view";
import { showAllTitle } from "../../tests/_parts/words";
import { KIND_PLURALS, MODULE_NAMES } from "../../tests/_words/test-words";
import tests from "../../tests/tests.module.css";
import styles from "./results.module.css";
import type { ResultsBox, ResultsSection, ResultsShowAll, ResultsView as View } from "./view";
import { countWords, figureWords, noneInBoxWords, RESULTS, subWords } from "./words";

/**
 * The Results page (ticket 34; stories 137, 139 and 270; decisions 131 and 186; prototype:
 * Results): the introduction, the Module filters, how many Results, then each Module with two
 * boxes, Express Mocks and Module Mocks, side by side on a wide screen and stacked on a phone,
 * each with its newest five and "Show all" when there are more, opening the pop-up of every
 * Result of that kind, a page at a time, searched by title. Every row opens its own Result. It
 * only shows what the server decided.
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

function Rows({
  rows,
  now,
  label,
}: Readonly<{ rows: View["sections"][number]["boxes"][0]["rows"]; now: Date; label: string }>) {
  return (
    <ol className={styles["list"]} aria-label={label}>
      {rows.map((row, index) => (
        <Row key={row.attemptId} row={row} now={now} index={index} />
      ))}
    </ol>
  );
}

function BoxHead({ module, box }: Readonly<{ module: PageModule; box: ResultsBox }>) {
  const id = `${module}-${box.kind}`;
  return (
    <div className={tests["boxhead"]}>
      <h3 id={`results-${id}`} className={tests["tgrouph"]}>
        {KIND_PLURALS[box.kind]} <span>{box.total}</span>
      </h3>
      {box.more ? (
        <Link
          id={`show-${id}`}
          className={tests["seeall"]}
          data-m={module}
          href={box.showHref}
          scroll={false}
          aria-label={`${RESULTS.showAll}: ${showAllTitle(module, box.kind)}`}
        >
          {RESULTS.showAll}
          <ArrowRight {...ICON} />
        </Link>
      ) : null}
    </div>
  );
}

function Box({ view, module, box }: Readonly<{ view: View; module: PageModule; box: ResultsBox }>) {
  return (
    <section className={tests["tgroup"]} aria-labelledby={`results-${module}-${box.kind}`}>
      <BoxHead module={module} box={box} />
      {box.rows.length === 0 ? (
        <p className={tests["empty"]}>{noneInBoxWords(box.kind, module)}</p>
      ) : (
        <Rows rows={box.rows} now={view.now} label={`${KIND_PLURALS[box.kind]}, newest first`} />
      )}
    </section>
  );
}

function Section({ view, section }: Readonly<{ view: View; section: ResultsSection }>) {
  const { module, boxes } = section;
  return (
    <section className={tests["msec"]} data-m={module} aria-labelledby={`results-${module}`}>
      <div className={tests["mhead"]}>
        <span className={tests["chip"]} data-m={module}>
          <ModuleGlyph module={module} />
        </span>
        <h2 id={`results-${module}`} className={tests["grow"]}>
          {MODULE_NAMES[module]}
        </h2>
      </div>
      <div className={tests["tgroups"]}>
        <Box view={view} module={module} box={boxes[0]} />
        <Box view={view} module={module} box={boxes[1]} />
      </div>
    </section>
  );
}

function ShowAll({ shown, now }: Readonly<{ shown: ResultsShowAll; now: Date }>): ReactNode {
  return (
    <ShowAllDialog
      title={showAllTitle(shown.module, shown.kind)}
      closeHref={shown.closeHref}
      searchHref={shown.searchHref}
      query={shown.query}
      page={shown.found.page}
      pages={shown.found.pages}
      total={shown.found.total}
      previousHref={shown.previousHref}
      nextHref={shown.nextHref}
      empty={RESULTS.noMatch}
      returnFocusId={`show-${shown.module}-${shown.kind}`}
    >
      <Rows
        rows={shown.found.rows}
        now={now}
        label={`${showAllTitle(shown.module, shown.kind)}, newest first`}
      />
    </ShowAllDialog>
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
  const nothing = view.total === 0 && view.filter === "all";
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
          <PendingArea>
            <ModuleFilters filter={view.filter} base="/results" label={RESULTS.filters} />
            <PendingSection>
              <p className={styles["count"]} role="status">
                {countWords(view.total, view.filter)}
              </p>
              {view.sections.map((section) => (
                <Section key={section.module} view={view} section={section} />
              ))}
            </PendingSection>
          </PendingArea>
        </div>
      )}
      {view.showAll === null ? null : <ShowAll shown={view.showAll} now={view.now} />}
    </div>
  );
}
