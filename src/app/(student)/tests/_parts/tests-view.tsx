import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MarkShapes } from "@/components/brand/solvix-mark";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { ComingSoon } from "@/components/ui/coming-soon";
import { ShowAllDialog } from "@/components/show-all/show-all-dialog";

import { KIND_PLURALS, MODULE_NAMES } from "../_words/test-words";
import styles from "../tests.module.css";
import { PendingArea, PendingSection } from "@/components/brand/link-pending";

import { ModuleFilters } from "./filters";
import { TestCard } from "./test-card";
import type { KindBox, ModuleSection, PageModule, ShowAllView, TestsView as View } from "./view";
import { allTakenWords, BLURBS, noTestsWords, showAllTitle, TESTS } from "./words";

/**
 * The Tests page (ticket 24; stories 60 to 69; decision 186; prototype: Tests): the one-line
 * introduction, the Module filters, a test left running, then each Module (all three under
 * "All", one under its filter) with two boxes, Express Mocks and Module Mocks, each showing its
 * first few Tests and "Show all" when there are more; Speaking and the Full Mock "Coming soon"
 * under "All". "Show all" opens the pop-up of every Test of that Module and Test Kind. It only
 * shows what the server decided.
 */

function SectionHead({ module }: Readonly<{ module: PageModule }>): ReactNode {
  return (
    <div className={styles["mhead"]}>
      <span className={styles["chip"]} data-m={module}>
        <ModuleGlyph module={module} />
      </span>
      <div className={styles["grow"]}>
        <h2 id={`tests-${module}`}>{MODULE_NAMES[module]}</h2>
        <p>{BLURBS[module]}</p>
      </div>
    </div>
  );
}

function Grid({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return <div className={styles["tgrid"]}>{children}</div>;
}

const boxId = (module: PageModule, box: KindBox): string => `${module}-${box.kind}`;

function BoxHead({ module, box }: Readonly<{ module: PageModule; box: KindBox }>): ReactNode {
  return (
    <div className={styles["boxhead"]}>
      <h3 id={`box-${boxId(module, box)}`} className={styles["tgrouph"]}>
        {KIND_PLURALS[box.kind]} <span>{box.count}</span>
      </h3>
      {box.more ? (
        <Link
          id={`show-${boxId(module, box)}`}
          className={styles["seeall"]}
          href={box.showHref}
          scroll={false}
          aria-label={`${TESTS.showAll}: ${showAllTitle(module, box.kind)}`}
        >
          {TESTS.showAll}
          <ArrowRight aria-hidden="true" strokeWidth={2.6} />
        </Link>
      ) : null}
    </div>
  );
}

function Box({ module, box, at }: Readonly<{ module: PageModule; box: KindBox; at: number }>) {
  return (
    <section className={styles["tgroup"]} aria-labelledby={`box-${boxId(module, box)}`}>
      <BoxHead module={module} box={box} />
      {box.count === 0 ? <p className={styles["empty"]}>{noTestsWords(box.kind)}</p> : null}
      {box.allTaken ? <p className={styles["empty"]}>{allTakenWords(box.kind)}</p> : null}
      {box.cards.length > 0 ? (
        <Grid>
          {box.cards.map((card, index) => (
            <TestCard key={card.id} card={card} index={at + index} />
          ))}
        </Grid>
      ) : null}
    </section>
  );
}

function Section({ section, at }: Readonly<{ section: ModuleSection; at: number }>): ReactNode {
  const { module, boxes } = section;
  return (
    <section className={styles["msec"]} data-m={module} aria-labelledby={`tests-${module}`}>
      <SectionHead module={module} />
      <div className={styles["tgroups"]}>
        <Box module={module} box={boxes[0]} at={at} />
        <Box module={module} box={boxes[1]} at={at + boxes[0].cards.length} />
      </div>
    </section>
  );
}

function Soon(): ReactNode {
  return (
    <div className={styles["soongrid"]}>
      <div className={styles["sooncard"]} data-m="speaking">
        <span className={styles["chip"]} data-m="speaking" data-soon="true">
          <ModuleGlyph module="speaking" />
        </span>
        <div className={styles["grow"]}>
          <h3>{MODULE_NAMES.speaking}</h3>
          <p>{BLURBS.speaking}</p>
        </div>
        <ComingSoon />
      </div>
      <div className={styles["sooncard"]}>
        <span className={styles["chip"]} data-soon="true">
          <MarkShapes />
        </span>
        <div className={styles["grow"]}>
          <h3>Full Mock</h3>
          <p>{BLURBS.full}</p>
        </div>
        <ComingSoon />
      </div>
    </div>
  );
}

function ShowAll({ shown }: Readonly<{ shown: ShowAllView }>): ReactNode {
  return (
    <ShowAllDialog
      title={showAllTitle(shown.module, shown.kind)}
      closeHref={shown.closeHref}
      searchHref={shown.searchHref}
      query={shown.query}
      page={shown.page}
      pages={shown.pages}
      total={shown.total}
      previousHref={shown.previousHref}
      nextHref={shown.nextHref}
      empty={TESTS.noMatch}
      returnFocusId={`show-${shown.module}-${shown.kind}`}
    >
      <Grid>
        {shown.cards.map((card, index) => (
          <TestCard key={card.id} card={card} index={index} />
        ))}
      </Grid>
    </ShowAllDialog>
  );
}

function Body({ view }: Readonly<{ view: View }>): ReactNode {
  return (
    <>
      {view.sections.map((section, index) => (
        <Section key={section.module} section={section} at={index * 2} />
      ))}
      {view.filter === "all" ? <Soon /> : null}
      {view.showAll === null ? null : <ShowAll shown={view.showAll} />}
    </>
  );
}

export function TestsView({
  view,
  running,
}: Readonly<{ view: View; running: ReactNode }>): ReactNode {
  return (
    <div className={styles["tests"]}>
      <header className={`${styles["head"] ?? ""} enter`}>
        <h1 id="page-title">{TESTS.title}</h1>
        <p>{TESTS.intro}</p>
      </header>
      <PendingArea>
        <ModuleFilters filter={view.filter} />
        {running}
        <PendingSection>
          <Body view={view} />
        </PendingSection>
      </PendingArea>
    </div>
  );
}
