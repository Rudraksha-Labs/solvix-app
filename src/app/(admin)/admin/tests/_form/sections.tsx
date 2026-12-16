"use client";

import { Plus } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import {
  addSection,
  canAddSection,
  copySection,
  groupRanges,
  moveSection,
  removeSection,
  sectionCount,
  type GroupRange,
  type Work,
} from "@/lib/test-form";

import { Tools } from "./bits";
import { useForm } from "./form-context";
import { SECTION_WORD, SECTIONS_WORD, sectionName, shortRange } from "./form-words";
import styles from "./form.module.css";
import { PartEditor } from "./part";
import { PassageEditor } from "./passage";
import { TaskEditor } from "./task";

/**
 * The passages, parts or tasks as tabs (stories 216, 219 and 221): one open at a time, each
 * added, copied, moved and removed; question numbers follow the order on their own.
 */

function tabLine(work: Work, index: number, ranges: readonly (readonly GroupRange[])[]): string {
  if (work.module === "writing") {
    const task = work.tasks[index];
    return task !== undefined && task.text.trim() !== "" && task.modelAnswer.trim() !== ""
      ? "Filled in"
      : "To fill in";
  }
  const own = ranges[index] ?? [];
  const first = own[0];
  const last = own.at(-1);
  return shortRange(
    first === undefined || last === undefined ? undefined : { from: first.from, to: last.to },
  );
}

/**
 * The tabs stay at the top while a part scrolls under them, just below the form's own bar when
 * that bar stays at the top too (from 1100 px). The bar's height changes with the title, so it is
 * measured and kept in `--form-bar-h` (set through the CSSOM, which the CSP allows).
 */
function useFormBarHeight(): void {
  useEffect(() => {
    const bar = document.querySelector("[data-form-bar]");
    const root = document.documentElement;
    const place = (): void => {
      const stuck = bar instanceof HTMLElement && getComputedStyle(bar).position === "sticky";
      const height = stuck ? bar.getBoundingClientRect().height : 0;
      root.style.setProperty("--form-bar-h", `${String(Math.round(height))}px`);
    };
    place();
    // Without ResizeObserver (older browsers, tests), a new window size still measures again.
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    if (bar !== null) watch?.observe(bar);
    window.addEventListener("resize", place);
    return () => {
      watch?.disconnect();
      window.removeEventListener("resize", place);
      root.style.removeProperty("--form-bar-h");
    };
  }, []);
}

/** After a tab is chosen, brings the tabs back to the top if the page had scrolled past them. */
function showTabsAtTop(): void {
  window.requestAnimationFrame(() => {
    const top = document.getElementById("section-top");
    if (top === null) return;
    const under = Number.parseFloat(getComputedStyle(top).scrollMarginTop) || 0;
    if (top.getBoundingClientRect().top < under) top.scrollIntoView({ block: "start" });
  });
}

function Tabs({
  tab,
  setTab,
}: Readonly<{ tab: number; setTab: (tab: number) => void }>): ReactNode {
  const { work } = useForm();
  useFormBarHeight();
  const count = sectionCount(work);
  const ranges = groupRanges(work);
  if (count < 2) return null;
  return (
    <div className={styles["tabs"]} role="tablist" aria-label={SECTIONS_WORD[work.module]}>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          role="tab"
          id={`tab-${String(index)}`}
          aria-selected={index === tab}
          aria-controls="section-panel"
          onClick={() => {
            setTab(index);
            showTabsAtTop();
          }}
        >
          <b>{sectionName(work, index)}</b>
          <span>{tabLine(work, index, ranges)}</span>
        </button>
      ))}
    </div>
  );
}

type TabProps = { readonly tab: number; readonly setTab: (tab: number) => void };

function AddSection({ setTab }: Readonly<TabProps>): ReactNode {
  const { work, edit } = useForm();
  if (!canAddSection(work)) return null;
  return (
    <Button
      variant="ghost"
      small
      onClick={() => {
        edit(addSection);
        setTab(sectionCount(work));
      }}
    >
      <Plus aria-hidden="true" />
      Add a {SECTION_WORD[work.module].toLowerCase()}
    </Button>
  );
}

function SectionTools({ tab, setTab }: Readonly<TabProps>): ReactNode {
  const { work, edit } = useForm();
  const count = sectionCount(work);
  return (
    <div className={styles["sub"]}>
      <h2>{sectionName(work, tab)}</h2>
      <Tools
        name={sectionName(work, tab).toLowerCase()}
        index={tab}
        count={count}
        move={(by) => {
          edit((now) => moveSection(now, tab, by));
          setTab(tab + by);
        }}
        copy={
          canAddSection(work)
            ? () => {
                edit((now) => copySection(now, tab));
              }
            : undefined
        }
        remove={() => {
          edit((now) => removeSection(now, tab));
          setTab(Math.max(0, tab - 1));
        }}
        removable={count > 1}
      />
      <AddSection tab={tab} setTab={setTab} />
    </div>
  );
}

function SectionBody({
  tab,
  problems,
}: Readonly<{ tab: number; problems: readonly string[] }>): ReactNode {
  const { work } = useForm();
  const ranges = groupRanges(work)[tab] ?? [];
  if (work.module === "reading") {
    const passage = work.passages[tab];
    return passage === undefined ? null : (
      <PassageEditor section={tab} passage={passage} ranges={ranges} problems={problems} />
    );
  }
  if (work.module === "listening") {
    const part = work.parts[tab];
    return part === undefined ? null : (
      <PartEditor
        section={tab}
        part={part}
        ranges={ranges}
        problems={problems}
        recording={work.recording}
      />
    );
  }
  const task = work.tasks[tab];
  return task === undefined ? null : <TaskEditor key={tab} section={tab} task={task} />;
}

export function Sections({
  tab,
  setTab,
  problems,
}: Readonly<{
  tab: number;
  setTab: (tab: number) => void;
  problems: readonly string[];
}>): ReactNode {
  const { work } = useForm();
  const many = sectionCount(work) > 1;
  return (
    <>
      <span id="section-top" className={styles["sectionTop"]} aria-hidden="true" />
      <Tabs tab={tab} setTab={setTab} />
      <div
        id="section-panel"
        className={styles["panel"]}
        role={many ? "tabpanel" : "group"}
        aria-labelledby={many ? `tab-${String(tab)}` : undefined}
        aria-label={many ? undefined : sectionName(work, tab)}
      >
        <SectionTools tab={tab} setTab={setTab} />
        <SectionBody key={tab} tab={tab} problems={problems} />
      </div>
    </>
  );
}
