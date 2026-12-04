import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MarkShapes } from "@/components/brand/solvix-mark";
import { ModuleGlyph } from "@/components/brand/module-glyph";
import { ComingSoon } from "@/components/ui/coming-soon";

import { KIND_PLURALS, MODULE_NAMES } from "../_words/test-words";
import styles from "../tests.module.css";
import { filterHref, ModuleFilters } from "./filters";
import { TestCard } from "./test-card";
import type { AllSection, KindBox, PageModule, TestsView as View } from "./view";
import { allTakenWords, BLURBS, noTestsWords, seeAllWords, TESTS } from "./words";

/**
 * The Tests page (ticket 24; stories 60 to 69; prototype: Tests, under All and under one
 * Module): the one-line introduction, the Module filters, a test left running, then under "All"
 * each Module's next two Tests with "See all N Tests" and Speaking and the Full Mock "Coming
 * soon"; under one Module, two boxes, new Tests first, then "Taken before". It only shows what
 * the server decided.
 */

function SectionHead({
  module,
  count,
  seeAll,
}: Readonly<{ module: PageModule; count: number; seeAll: boolean }>): ReactNode {
  return (
    <div className={styles["mhead"]}>
      <span className={styles["chip"]} data-m={module}>
        <ModuleGlyph module={module} />
      </span>
      <div className={styles["grow"]}>
        <h2 id={`tests-${module}`}>{MODULE_NAMES[module]}</h2>
        <p>{BLURBS[module]}</p>
      </div>
      {seeAll ? (
        <Link className={styles["seeall"]} href={filterHref(module)} scroll={false}>
          {seeAllWords(count)}
          <ArrowRight aria-hidden="true" strokeWidth={2.6} />
        </Link>
      ) : null}
    </div>
  );
}

function Grid({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return <div className={styles["tgrid"]}>{children}</div>;
}

function AllModule({ section, at }: Readonly<{ section: AllSection; at: number }>): ReactNode {
  const { module, count, cards } = section;
  return (
    <section className={styles["msec"]} data-m={module} aria-labelledby={`tests-${module}`}>
      <SectionHead module={module} count={count} seeAll={count > 0} />
      {cards.length === 0 ? (
        <p className={styles["empty"]}>{TESTS.noneYet}</p>
      ) : (
        <Grid>
          {cards.map((card, index) => (
            <TestCard key={card.id} card={card} index={at + index} />
          ))}
        </Grid>
      )}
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

function Box({ box }: Readonly<{ box: KindBox }>): ReactNode {
  const id = `box-${box.kind}`;
  return (
    <section className={styles["tgroup"]} aria-labelledby={id}>
      <h3 id={id} className={styles["tgrouph"]}>
        {KIND_PLURALS[box.kind]} <span>{box.count}</span>
      </h3>
      {box.count === 0 ? <p className={styles["empty"]}>{noTestsWords(box.kind)}</p> : null}
      {box.count > 0 && box.fresh.length === 0 ? (
        <p className={styles["empty"]}>{allTakenWords(box.kind)}</p>
      ) : null}
      {box.fresh.length > 0 ? (
        <Grid>
          {box.fresh.map((card, index) => (
            <TestCard key={card.id} card={card} index={index} />
          ))}
        </Grid>
      ) : null}
      {box.before.length > 0 ? (
        <>
          <h4 className={styles["tgroupsub"]}>{TESTS.takenBefore}</h4>
          <Grid>
            {box.before.map((card, index) => (
              <TestCard key={card.id} card={card} index={box.fresh.length + index} />
            ))}
          </Grid>
        </>
      ) : null}
    </section>
  );
}

function Body({ view }: Readonly<{ view: View }>): ReactNode {
  if (view.filter === "all")
    return (
      <>
        {view.sections.map((section, index) => (
          <AllModule key={section.module} section={section} at={index * 2} />
        ))}
        <Soon />
      </>
    );
  return (
    <section
      className={styles["msec"]}
      data-m={view.filter}
      aria-labelledby={`tests-${view.filter}`}
    >
      <SectionHead module={view.filter} count={view.count} seeAll={false} />
      <div className={styles["tgroups"]}>
        {view.boxes.map((box) => (
          <Box key={box.kind} box={box} />
        ))}
      </div>
    </section>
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
      <ModuleFilters filter={view.filter} />
      {running}
      <Body view={view} />
    </div>
  );
}
