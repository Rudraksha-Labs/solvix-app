import type { ReactNode } from "react";

import { SolvixMark } from "@/components/brand/solvix-mark";
import { ButtonLink } from "@/components/form/button";
import { MissingPiece } from "@/components/ui/missing-piece";

import styles from "./standalone.module.css";

/**
 * Not found for an address with no page (story 264; design system 10.17): the Solvix mark, the
 * four Module chips, a kind line and a way home.
 */
export default function NotFound(): ReactNode {
  return (
    <div className={styles["standalone"]}>
      <header className={styles["top"]}>
        <SolvixMark />
      </header>
      <main>
        <MissingPiece
          title="This piece is missing"
          line="There is no page at this address. The rest of the board is where you left it."
        >
          <ButtonLink href="/">Back to Home</ButtonLink>
        </MissingPiece>
      </main>
    </div>
  );
}
