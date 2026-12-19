"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Work } from "@/lib/test-form";
import type { SaveWorkResult, WorkFacts } from "@/modules/question-bank";

import { saveTestWorkAction } from "../form-actions";
import type { SaveStatus } from "./form-words";

/**
 * Saving the form as the Admin works (story 223): a short pause after the last change sends the
 * whole work, one save at a time, the newest work last. The server keeps it as a Draft even while
 * unfinished and answers what is still missing. Leaving with changes not yet saved asks first.
 */

export const SAVE_PAUSE_MS = 800;

export type Saved = WorkFacts & { readonly version: number | null };

type SaveOne = (testId: string, work: Work) => Promise<SaveWorkResult | null>;

/** One save through the admin action; null when it did not go through. */
export const sendWork: SaveOne = async (testId, work) => {
  const data = new FormData();
  data.set("testId", testId);
  data.set("work", JSON.stringify(work));
  try {
    const answer = await saveTestWorkAction(null, data);
    if (answer?.ok !== true || !("ok" in answer.data)) return null;
    return answer.data;
  } catch {
    return null;
  }
};

export type Autosave = {
  readonly status: SaveStatus;
  readonly saved: Saved;
  /** Saves now, after any save on its way; answers what the server said, or null if not saved. */
  readonly flush: () => Promise<Saved | null>;
};

function useLeaveWarning(unsaved: boolean): void {
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved]);
}

function savedOf(result: Extract<SaveWorkResult, { ok: true }>): Saved {
  const { present, videos, problems, version } = result;
  return { present, videos, problems, version };
}

type Sender = {
  readonly send: () => Promise<Saved | null>;
  readonly status: SaveStatus;
  readonly saved: Saved;
  readonly setStatus: (status: SaveStatus) => void;
};

/** The newest work, and the save on its way, which the next save waits for. */
type Kept = { newest: Work; running: Promise<Saved | null> };

type Now = { readonly status: SaveStatus; readonly saved: Saved };

/**
 * A save that did not go through: refused because the work repeats another Test's recording
 * (spec "No repeats"), with why in what to fix; or not sent at all.
 */
function notSaved(was: Now, result: SaveWorkResult | null): Now {
  if (result?.ok === false && result.reason === "repeats")
    return { status: "refused", saved: { ...was.saved, problems: result.problems } };
  return { ...was, status: "failed" };
}

function useSender(testId: string, work: Work, first: Saved, save: SaveOne): Sender {
  const [now, setNow] = useState<Now>({ status: "saved", saved: first });
  const kept = useRef<Kept>({ newest: work, running: Promise.resolve(first) });
  useEffect(() => {
    kept.current.newest = work;
  }, [work]);
  const send = useCallback((): Promise<Saved | null> => {
    kept.current.running = kept.current.running.then(async () => {
      const sending = kept.current.newest;
      setNow((was) => ({ ...was, status: "saving" }));
      const result = await save(testId, sending);
      if (!result?.ok) {
        setNow((was) => notSaved(was, result));
        return null;
      }
      const fresh = kept.current.newest === sending;
      setNow((was) => ({ status: fresh ? "saved" : was.status, saved: savedOf(result) }));
      return fresh ? savedOf(result) : null;
    });
    return kept.current.running;
  }, [save, testId]);
  const setStatus = useCallback((status: SaveStatus) => {
    setNow((was) => ({ ...was, status }));
  }, []);
  return { send, status: now.status, saved: now.saved, setStatus };
}

/** Saves the work a moment after each change, and on demand. */
export function useAutosave(
  testId: string,
  work: Work,
  first: Saved,
  save: SaveOne = sendWork,
): Autosave {
  const sender = useSender(testId, work, first, save);
  const { send, setStatus } = sender;
  const last = useRef(work);
  useEffect(() => {
    if (last.current === work) return undefined;
    last.current = work;
    setStatus("unsaved");
    const timer = window.setTimeout(() => void send(), SAVE_PAUSE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [work, send, setStatus]);
  useLeaveWarning(sender.status !== "saved");
  return { status: sender.status, saved: sender.saved, flush: send };
}
