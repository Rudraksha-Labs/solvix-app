"use client";

import type { ReactNode } from "react";

import { SomethingWentWrong } from "@/components/ui/something-went-wrong";

/**
 * A Student page that failed, inside the frame (story 264): a kind message and "Try again". The
 * error itself is logged on the server; its message and digest are never shown.
 */
export default function StudentError({ reset }: Readonly<{ reset: () => void }>): ReactNode {
  return <SomethingWentWrong retry={reset} />;
}
