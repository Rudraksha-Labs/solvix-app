"use client";

import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { Button, ButtonLink } from "@/components/form/button";

import { MissingPiece } from "./missing-piece";

/**
 * Something went wrong (story 264; design system 10.17): a short, safe message saying what to do
 * next, "Try again" and a way home. Never the error's details, codes or stack.
 */
export function SomethingWentWrong({
  retry,
  home = "/",
}: Readonly<{ retry: () => void; home?: string }>): ReactNode {
  return (
    <MissingPiece
      title="Something went wrong"
      line="That did not work this time. Try again, or go back home; nothing you saved is lost."
    >
      <Button onClick={retry}>
        <RotateCcw aria-hidden="true" strokeWidth={2.4} />
        Try again
      </Button>
      <ButtonLink href={home} variant="ghost">
        Back to Home
      </ButtonLink>
    </MissingPiece>
  );
}
