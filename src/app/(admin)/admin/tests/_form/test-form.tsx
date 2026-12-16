"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { useToast } from "@/components/toast/toast";
import type { Work } from "@/lib/test-form";
import type { TestState, VideoState } from "@/modules/question-bank";

import { Asking, type Open } from "../_parts/action-dialogs";
import { useTestAction } from "../_parts/use-test-action";
import { Actions, Bar, type BarActions } from "./bar";
import { Details } from "./details";
import { KindChoice } from "./kind-choice";
import { FormProvider, type FormShared } from "./form-context";
import { plural, type LinkState } from "./form-words";
import styles from "./form.module.css";
import { Outline, ProblemsPanel, type GoTo } from "./outline";
import { Sections } from "./sections";
import { useAutosave, type Autosave, type Saved } from "./use-autosave";

/**
 * Adding or editing a Test by hand (ticket 29; stories 215 to 225; prototype: Admin, Add a Test):
 * the bar, the problems panel, the outline, the details and the passages, parts or tasks. The
 * work is saved as the Admin goes (story 223); Publish saves first and is refused with the reasons
 * listed; Preview saves first and opens the Test as a Student would take it.
 */

export type FormStart = Saved & {
  readonly id: string;
  readonly state: TestState;
  readonly timesTaken: number;
  readonly work: Work;
  /** Short-lived addresses of the Test's files, by name. */
  readonly files: Readonly<Record<string, string | null>>;
};

function linksOf(videos: Readonly<Record<string, VideoState>>): Record<string, LinkState> {
  return Object.fromEntries(
    Object.entries(videos).map(([id, video]): [string, LinkState] => [
      id,
      video.state === "plays"
        ? { state: "plays", seconds: video.seconds, listed: video.listed }
        : { state: "broken", problem: video.problem ?? "The video does not play." },
    ]),
  );
}

type Known = {
  readonly files: Readonly<Record<string, string | null>>;
  readonly links: Readonly<Record<string, LinkState>>;
};

function useShared(start: FormStart): FormShared {
  const [work, setWork] = useState(start.work);
  const [known, setKnown] = useState<Known>(() => ({
    files: start.files,
    links: linksOf(start.videos),
  }));
  return useMemo(
    () => ({
      ...{ testId: start.id, work, edit: setWork, files: known.files, links: known.links },
      addFile: (name: string, url: string | null) => {
        setKnown((now) => ({ ...now, files: { ...now.files, [name]: url } }));
      },
      setLink: (videoId: string, link: LinkState) => {
        setKnown((now) => ({ ...now, links: { ...now.links, [videoId]: link } }));
      },
    }),
    [start.id, work, known],
  );
}

type Place = {
  readonly tab: number;
  readonly setTab: (tab: number) => void;
  readonly goTo: GoTo;
  readonly outline: boolean;
  readonly setOutline: (open: boolean) => void;
};

/** Scrolls to a place in the form once it is drawn, and puts the focus there. */
function scrollTo(anchor: string): void {
  window.requestAnimationFrame(() => {
    const target = document.getElementById(anchor);
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  });
}

/** Which passage, part or task is open, and going to a place in the form. */
function usePlace(): Place {
  const [tab, setTab] = useState(0);
  const [outline, setOutline] = useState(false);
  const goTo: GoTo = (section, anchor) => {
    if (section !== null) setTab(section);
    setOutline(false);
    scrollTo(anchor);
  };
  return { tab, setTab, goTo, outline, setOutline };
}

type Flow = {
  readonly open: Open;
  readonly setOpen: (open: Open) => void;
  readonly showProblems: boolean;
  readonly setShowProblems: (show: boolean) => void;
  readonly publish: () => void;
  readonly preview: () => void;
  readonly back: (event: MouseEvent<HTMLAnchorElement>) => void;
};

const NOT_SAVED = "Not saved yet. Check the connection and try again.";
const LEAVE = "Your last changes are not saved. Leave anyway?";

type Shown = { readonly open: Open; readonly problems: boolean };

/** Saves the newest work, then goes; asks first if it could not be saved. */
function useLeave(save: Autosave): (to: string) => void {
  const router = useRouter();
  return (to) => {
    void save.flush().then((saved) => {
      if (saved !== null || window.confirm(LEAVE)) router.push(to);
    });
  };
}

type Showing = Pick<Flow, "open" | "setOpen" | "showProblems" | "setShowProblems">;

/** The dialog open now, and whether the problems panel shows. */
function useShowing(): Showing {
  const [shown, setShown] = useState<Shown>({ open: null, problems: false });
  return {
    ...{ open: shown.open, showProblems: shown.problems },
    setOpen: (open) => {
      setShown((now) => ({ ...now, open }));
    },
    setShowProblems: (problems) => {
      setShown((now) => ({ ...now, problems }));
    },
  };
}

/** Publish, Preview and the way back, each saving the newest work first. */
function useFlow(start: FormStart, save: Autosave): Flow {
  const showing = useShowing();
  const toast = useToast();
  const leave = useLeave(save);
  const { setOpen, setShowProblems } = showing;
  return {
    ...showing,
    publish: () => {
      void save.flush().then((saved) => {
        if (saved === null) toast.show(NOT_SAVED, "failed");
        else if (saved.problems.length === 0) setOpen("publish");
        else {
          setShowProblems(true);
          toast.show(`Not published: ${plural(saved.problems.length, "thing")} to fix.`, "failed");
        }
      });
    },
    preview: () => {
      leave(`/admin/tests/${start.id}/preview`);
    },
    back: (event) => {
      if (save.status === "saved") return;
      event.preventDefault();
      leave("/admin/tests");
    },
  };
}

type Parts = {
  readonly start: FormStart;
  readonly save: Autosave;
  readonly place: Place;
  readonly flow: Flow;
};

function showProblemsOf({ place, flow }: Readonly<Pick<Parts, "place" | "flow">>): () => void {
  return () => {
    flow.setShowProblems(true);
    place.goTo(null, "problems");
  };
}

function OutlineSheet({ save, place, flow }: Readonly<Parts>): ReactNode {
  if (!place.outline) return null;
  return (
    <Dialog
      open
      sheet
      title="Outline"
      onOpenChange={(now) => {
        place.setOutline(now);
      }}
    >
      <Outline
        tab={place.tab}
        problems={save.saved.problems}
        goTo={place.goTo}
        showProblems={showProblemsOf({ place, flow })}
      />
    </Dialog>
  );
}

function Body(parts: Readonly<Parts>): ReactNode {
  const { start, save, place, flow } = parts;
  const { problems } = save.saved;
  return (
    <>
      {flow.showProblems ? (
        <ProblemsPanel
          state={start.state}
          problems={problems}
          goTo={place.goTo}
          onClose={() => {
            flow.setShowProblems(false);
          }}
        />
      ) : null}
      <div className={styles["cols"]}>
        <aside className={styles["side"]}>
          <Outline
            tab={place.tab}
            problems={problems}
            goTo={place.goTo}
            showProblems={showProblemsOf(parts)}
          />
        </aside>
        <div className={styles["main"]}>
          <Details state={start.state} />
          <Sections tab={place.tab} setTab={place.setTab} problems={problems} />
          <KindChoice flush={save.flush} />
        </div>
      </div>
      <OutlineSheet {...parts} />
    </>
  );
}

function barActions({ start, save, place, flow }: Readonly<Parts>, pending: boolean): BarActions {
  return {
    ...{ state: start.state, busy: pending || save.status === "saving" },
    onOutline: () => {
      place.setOutline(true);
    },
    ...{ onPreview: flow.preview, onPublish: flow.publish },
    onHide: () => {
      flow.setOpen("hide");
    },
  };
}

function useParts(start: FormStart, work: Work): Parts {
  const save = useAutosave(start.id, work, start);
  return { start, save, place: usePlace(), flow: useFlow(start, save) };
}

export function TestForm({ start }: Readonly<{ start: FormStart }>): ReactNode {
  const shared = useShared(start);
  const parts = useParts(start, shared.work);
  const test = {
    ...{ id: start.id, title: shared.work.title, state: start.state },
    ...{ timesTaken: start.timesTaken, problems: parts.save.saved.problems },
  };
  const act = useTestAction(test, "row", () => {
    parts.flow.setOpen(null);
  });
  const actions = barActions(parts, act.pending);
  return (
    <FormProvider value={shared}>
      <div className={styles["form"]}>
        <Bar
          {...actions}
          status={parts.save.status}
          problems={parts.save.saved.problems.length}
          onProblems={showProblemsOf(parts)}
          onBack={parts.flow.back}
        />
        <Body {...parts} />
        <div className={styles["foot"]}>
          <Actions {...actions} phone />
        </div>
      </div>
      <Asking test={test} open={parts.flow.open} setOpen={parts.flow.setOpen} act={act} />
    </FormProvider>
  );
}
