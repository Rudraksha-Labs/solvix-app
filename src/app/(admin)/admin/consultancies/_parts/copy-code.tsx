"use client";

import { Copy } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { useToast } from "@/components/toast/toast";

/** Copy a Partner Code (story 194; prototype: Consultancies), said in a toast. */
export function CopyCode({ code }: Readonly<{ code: string }>): ReactNode {
  const toast = useToast();
  return (
    <Button
      variant="ghost"
      small
      aria-label={`Copy the Partner Code ${code}`}
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => {
            toast.show(`Copied ${code}.`, "done");
          },
          () => {
            toast.show(`Could not copy. Select ${code} and copy it yourself.`, "failed");
          },
        );
      }}
    >
      <Copy aria-hidden="true" strokeWidth={2.2} />
      Copy
    </Button>
  );
}
