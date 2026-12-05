"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { stagger } from "@/lib/motion";

/**
 * A meter's fill (Progress, a Result's Question Types and Criteria). The page's Content Security
 * Policy refuses a `style` attribute written by the server, so the width is set on the element
 * once the page runs (empty until then, never full). With a place in the stagger it grows in
 * (`meter-in`); without one it is still.
 */
export function Fill({ share, index }: Readonly<{ share: number; index?: number }>): ReactNode {
  const fill = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const width = Math.min(1, Math.max(0, share)) * 100;
    fill.current?.style.setProperty("width", `${String(width)}%`);
  }, [share]);
  if (index === undefined) return <i ref={fill} />;
  return <i ref={fill} className="meter-in" {...stagger(index)} />;
}
