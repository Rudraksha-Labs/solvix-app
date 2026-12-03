/**
 * The Student navigation (story 42; design system 10.14): Home, Tests, Results and Progress, in
 * this order. No Premium tab (decision 83): the Tier badge leads to the Tiers page.
 */
export type NavItem = {
  readonly id: "home" | "tests" | "results" | "progress";
  readonly href: string;
  readonly label: string;
};

export const STUDENT_NAV: readonly NavItem[] = [
  { id: "home", href: "/", label: "Home" },
  { id: "tests", href: "/tests", label: "Tests" },
  { id: "results", href: "/results", label: "Results" },
  { id: "progress", href: "/progress", label: "Progress" },
];

/** The tab a page belongs to: its own address or one under it; none for the other pages. */
export function navItemFor(pathname: string): NavItem | undefined {
  return STUDENT_NAV.find((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
