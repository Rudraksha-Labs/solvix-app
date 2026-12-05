/**
 * The admin menu (story 175; prototype: Admin, the frame): every admin page, in the order of the
 * side menu. `phone` marks the four that sit in the phone's bottom bar beside "More"; `count`
 * names the waiting figure shown beside an item, filled by the ticket that builds that page.
 */
export type AdminCount = "requests" | "links" | "support";

export type AdminMenuItem = {
  readonly id: string;
  readonly href: string;
  readonly label: string;
  /** The shorter label in the phone's bottom bar. */
  readonly short: string;
  readonly phone: boolean;
  readonly count?: AdminCount;
};

export const ADMIN_MENU: readonly AdminMenuItem[] = [
  { id: "overview", href: "/admin", label: "Overview", short: "Overview", phone: true },
  {
    id: "requests",
    href: "/admin/requests",
    label: "Premium Requests",
    short: "Requests",
    phone: true,
    count: "requests",
  },
  { id: "students", href: "/admin/students", label: "Students", short: "Students", phone: true },
  {
    id: "consultancies",
    href: "/admin/consultancies",
    label: "Consultancies",
    short: "Consultancies",
    phone: false,
  },
  {
    id: "links",
    href: "/admin/links",
    label: "Consultancy links",
    short: "Links",
    phone: false,
    count: "links",
  },
  { id: "tests", href: "/admin/tests", label: "Question Bank", short: "Tests", phone: true },
  { id: "settings", href: "/admin/settings", label: "Settings", short: "Settings", phone: false },
  { id: "marking", href: "/admin/marking", label: "AI Marking", short: "Marking", phone: false },
  {
    id: "support",
    href: "/admin/support",
    label: "Support",
    short: "Support",
    phone: false,
    count: "support",
  },
  { id: "admins", href: "/admin/admins", label: "Admins", short: "Admins", phone: false },
];

/** Admin pages below a menu item's page: one record (its address with its [id]) or a step. */
export const ADMIN_RECORD_ROUTES: readonly string[] = [
  "/admin/students/[id]",
  "/admin/students/[id]/results/[attemptId]",
  "/admin/consultancies/[id]",
  "/admin/tests/import",
  "/admin/tests/format",
  "/admin/tests/new",
  "/admin/tests/[id]",
  "/admin/tests/[id]/edit",
  "/admin/tests/[id]/preview",
];

/** Every admin address with a page (tests/admin-guard.test.ts keeps it true). */
export const ADMIN_ROUTES: readonly string[] = [
  ...ADMIN_MENU.map((item) => item.href),
  ...ADMIN_RECORD_ROUTES,
];

/** The menu item a path belongs to: the longest matching address. */
export function menuItemFor(pathname: string): AdminMenuItem | undefined {
  return ADMIN_MENU.filter(
    (item) =>
      pathname === item.href || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)),
  ).at(-1);
}

/** The waiting figures beside menu items; a missing one shows nothing. */
export type AdminCounts = Readonly<Partial<Record<AdminCount, number>>>;
