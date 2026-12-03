"use client";

import { useSyncExternalStore } from "react";
import type { z } from "zod";

/**
 * A value a running test keeps in the browser beside its answers (ticket 20: the highlights and
 * the flags), so that it survives a reload of the Attempt. It is the Student's own aid, not an
 * answer, so the server does not hold it. What is read back is checked with its schema; a value
 * that is broken or changed by hand is dropped, never trusted.
 */

export type Kept<T> = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: () => T;
  readonly set: (value: T) => void;
};

type KeptOptions<T> = {
  readonly key: string;
  readonly schema: z.ZodType<T>;
  readonly empty: T;
  readonly storage: () => Storage | null;
};

function readBack<T>(options: KeptOptions<T>): T {
  try {
    const text = options.storage()?.getItem(options.key) ?? null;
    if (text === null) return options.empty;
    const read = options.schema.safeParse(JSON.parse(text));
    return read.success ? read.data : options.empty;
  } catch {
    return options.empty;
  }
}

function writeDown<T>(options: KeptOptions<T>, value: T): void {
  try {
    options.storage()?.setItem(options.key, JSON.stringify(value));
  } catch {
    // The browser may refuse (private mode, full): the value is still kept for this visit.
  }
}

export function keptValue<T>(options: KeptOptions<T>): Kept<T> {
  const listeners = new Set<() => void>();
  let value: { readonly current: T } | null = null;
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => {
      value ??= { current: readBack(options) };
      return value.current;
    },
    set: (next) => {
      value = { current: next };
      writeDown(options, next);
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}

/** The kept value as React sees it; the server draws it empty. */
export function useKept<T>(kept: Kept<T>, empty: T): T {
  return useSyncExternalStore(kept.subscribe, kept.get, () => empty);
}

/** The browser's own storage, where there is one. */
export function browserStorage(): Storage | null {
  return typeof window === "undefined" ? null : window.localStorage;
}
