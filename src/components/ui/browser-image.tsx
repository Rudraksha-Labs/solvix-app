"use client";

import Image, { type ImageProps } from "next/image";
import { useSyncExternalStore, type ReactNode } from "react";

/**
 * A picture drawn only once the page runs (ticket 44): next/image writes a `style` attribute into
 * the server's HTML, which the Content Security Policy refuses. In the browser React sets the
 * style on the element itself, which the policy allows. Until then an empty box of the same class
 * holds its place, named as the picture is.
 */
const nothingToWatch = (): (() => void) => () => undefined;

export function BrowserImage({
  alt,
  ...picture
}: Readonly<ImageProps & { alt: string }>): ReactNode {
  const running = useSyncExternalStore(
    nothingToWatch,
    () => true,
    () => false,
  );
  if (!running) return <span className={picture.className} role="img" aria-label={alt} />;
  return <Image alt={alt} {...picture} />;
}
