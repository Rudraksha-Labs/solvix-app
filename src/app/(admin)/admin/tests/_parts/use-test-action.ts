"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { useToast } from "@/components/toast/toast";
import type { FormState } from "@/lib/entry/server";

import type { ActionTest } from "./action-test";
import { copyTestAction, deleteTestAction, hideTestAction, publishTestAction } from "../actions";
import { actionWords, type TestAction, type TestActionResult } from "./words";

type Send = (previous: null, data: FormData) => Promise<FormState<TestActionResult>>;

const ACTIONS: Readonly<Record<TestAction, Send>> = {
  publish: publishTestAction,
  hide: hideTestAction,
  copy: copyTestAction,
  delete: deleteTestAction,
};

export type Where = "page" | "row";

export type TestActionRunner = {
  readonly run: (action: TestAction) => void;
  readonly pending: boolean;
};

/** Where the page goes after a change; null to stay and show the change. */
export function nextPage(
  action: TestAction,
  result: TestActionResult,
  where: Where,
): string | null {
  if (where !== "page") return null;
  if (action === "delete") return "/admin/tests";
  const copied = action === "copy" && "ok" in result && result.ok ? result.testId : undefined;
  return copied === undefined ? null : `/admin/tests/${copied}`;
}

/** Runs one action for this Test, says the answer in a toast, and moves on when it is done. */
export function useTestAction(test: ActionTest, where: Where, close: () => void): TestActionRunner {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (action: TestAction): void => {
    const data = new FormData();
    data.set("testId", test.id);
    start(async () => {
      const answer = await ACTIONS[action](null, data);
      const result: TestActionResult = answer?.ok === true ? answer.data : { problem: "not-found" };
      const words = actionWords(action, test.title, result);
      toast.show(words.text, words.failed ? "failed" : "done");
      close();
      if (words.failed) return;
      const next = nextPage(action, result, where);
      if (next === null) router.refresh();
      else router.push(next);
    });
  };
  return { run, pending };
}
