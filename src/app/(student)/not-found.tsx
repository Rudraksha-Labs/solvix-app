import type { ReactNode } from "react";

import { ButtonLink } from "@/components/form/button";
import { MissingPiece } from "@/components/ui/missing-piece";

/** Not found inside the Student frame (story 264; design system 10.17): a way home. */
export default function StudentNotFound(): ReactNode {
  return (
    <MissingPiece
      title="This piece is missing"
      line="There is no page at this address. The rest of the board is where you left it."
    >
      <ButtonLink href="/">Back to Home</ButtonLink>
    </MissingPiece>
  );
}
