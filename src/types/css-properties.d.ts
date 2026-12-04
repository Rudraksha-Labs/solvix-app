import "react";

declare module "react" {
  /** The design system's own custom properties set from a component (11.1: an entrance's place). */
  interface CSSProperties {
    "--i"?: string;
    /** A meter's fill, as a share of its track (10.11; ticket 23). */
    "--w"?: string;
  }
}
