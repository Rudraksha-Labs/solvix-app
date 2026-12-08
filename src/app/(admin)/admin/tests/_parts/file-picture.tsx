import { ImageOff } from "lucide-react";
import type { ReactNode } from "react";

import { BrowserImage } from "@/components/ui/browser-image";

import styles from "./content.module.css";

/** A picture's natural size is not known; these keep its shape while it loads. */
const PICTURE_SIZE = { width: 720, height: 480 } as const;

/**
 * A Test's picture as Students see it, by its short-lived address (tickets 28 and 09), with a
 * line saying where Students see it; a picture not added yet says so instead.
 */
export function FilePicture({
  name,
  url,
  alt,
  caption,
}: Readonly<{ name: string; url: string | undefined; alt: string; caption: string }>): ReactNode {
  if (url === undefined)
    return (
      <p className={styles["file"]} data-missing="true">
        <ImageOff aria-hidden="true" strokeWidth={2.2} />
        <span>{name} is not added yet: add it under Pictures and recordings.</span>
      </p>
    );
  return (
    <figure className={styles["figure"]}>
      <BrowserImage src={url} alt={alt} unoptimized {...PICTURE_SIZE} />
      <figcaption className={styles["file"]}>{caption}</figcaption>
    </figure>
  );
}
