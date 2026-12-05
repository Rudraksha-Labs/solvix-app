"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { staggerStyle } from "@/lib/motion";

/**
 * A meter's fill. The page's Content Security Policy refuses a `style` attribute written by the
 * server, so the width and the place in the stagger are set on the element once the page runs
 * (empty until then, never full).
 */
export function Fill({ share, index }: Readonly<{ share: number; index: number }>): ReactNode {
  const fill = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const width = Math.min(1, Math.max(0, share)) * 100;
    fill.current?.style.setProperty("width", `${String(width)}%`);
    fill.current?.style.setProperty("--i", staggerStyle(index)["--i"]);
  }, [share, index]);
  return <i ref={fill} className="meter-in" />;
}
