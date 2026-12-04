"use client";

import { createContext, useContext } from "react";

import type { Work } from "@/lib/test-form";

import type { LinkState } from "./form-words";

/**
 * What every part of the entry form shares: the work, the one way to change it, and what the
 * server last said about the Test's files and videos. The work changes only through `edit`, which
 * takes one of the `@/lib/test-form` operations, so every change is the same pure step a test can
 * check.
 */
export type FormShared = {
  readonly testId: string;
  readonly work: Work;
  readonly edit: (change: (work: Work) => Work) => void;
  /** The Test's files by name, with a short-lived address to show or play each. */
  readonly files: Readonly<Record<string, string | null>>;
  readonly addFile: (name: string, url: string | null) => void;
  readonly links: Readonly<Record<string, LinkState>>;
  readonly setLink: (videoId: string, link: LinkState) => void;
};

const FormContext = createContext<FormShared | null>(null);

export const FormProvider = FormContext.Provider;

export function useForm(): FormShared {
  const shared = useContext(FormContext);
  if (shared === null) throw new Error("useForm is used outside the entry form.");
  return shared;
}
