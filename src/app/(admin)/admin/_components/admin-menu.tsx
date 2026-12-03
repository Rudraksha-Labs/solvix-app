"use client";

import {
  BookOpen,
  Building2,
  Ellipsis,
  Inbox,
  LayoutGrid,
  LifeBuoy,
  Link2,
  PenLine,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";

import styles from "./admin-frame.module.css";
import { ADMIN_MENU, menuItemFor, type AdminCounts, type AdminMenuItem } from "./menu";
import { useMarker } from "@/components/nav/use-marker";

/**
 * The admin menu (story 175; design system 13.1): from 1100 px a side column of every page; below
 * it a bottom bar of four pages and "More", which opens the rest as a sheet by the thumb. Waiting
 * counts sit beside their pages, and More carries the counts of the pages behind it.
 */

const ICONS: Readonly<Record<string, LucideIcon>> = {
  overview: LayoutGrid,
  requests: Inbox,
  students: Users,
  consultancies: Building2,
  links: Link2,
  tests: BookOpen,
  settings: Settings,
  marking: PenLine,
  support: LifeBuoy,
  admins: ShieldCheck,
};

function countOf(item: AdminMenuItem, counts: AdminCounts): number {
  return item.count === undefined ? 0 : (counts[item.count] ?? 0);
}

function withCount(label: string, count: number): string | undefined {
  return count > 0 ? `${label}, ${String(count)} waiting` : undefined;
}

function Count({ value }: Readonly<{ value: number }>): ReactNode {
  return value > 0 ? (
    <b className={styles["count"]} aria-hidden="true">
      {value}
    </b>
  ) : null;
}

type ItemProps = {
  readonly item: AdminMenuItem;
  readonly counts: AdminCounts;
  readonly current: boolean;
  readonly short?: boolean;
};

function MenuLink({ item, counts, current, short = false }: Readonly<ItemProps>): ReactNode {
  const Icon = ICONS[item.id] ?? LayoutGrid;
  const label = short ? item.short : item.label;
  const count = countOf(item, counts);
  return (
    <Link
      href={item.href}
      className={styles["item"]}
      aria-current={current ? "page" : undefined}
      aria-label={withCount(label, count)}
    >
      <Icon aria-hidden="true" strokeWidth={2.2} />
      <span>{label}</span>
      <Count value={count} />
    </Link>
  );
}

function MoreSheet({
  open,
  onOpenChange,
  counts,
  currentId,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counts: AdminCounts;
  currentId: string | undefined;
}>): ReactNode {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Menu" sheet>
      <nav aria-label="All admin pages">
        <ul className={styles["morelist"]}>
          {ADMIN_MENU.map((item) => (
            <li
              key={item.id}
              onClickCapture={() => {
                onOpenChange(false);
              }}
            >
              <MenuLink item={item} counts={counts} current={item.id === currentId} />
            </li>
          ))}
        </ul>
      </nav>
    </Dialog>
  );
}

type ListProps = { readonly counts: AdminCounts; readonly currentId: string | undefined };

/** From 1100 px: every page in a side column. */
function SideList({ counts, currentId }: Readonly<ListProps>): ReactNode {
  const [attach, markerStyle] = useMarker(currentId);
  return (
    <ul className={styles["side"]} ref={attach}>
      <li aria-hidden="true" className={styles["marker"]} style={markerStyle} />
      {ADMIN_MENU.map((item) => (
        <li key={item.id}>
          <MenuLink item={item} counts={counts} current={item.id === currentId} />
        </li>
      ))}
    </ul>
  );
}

const BEHIND_MORE = ADMIN_MENU.filter((item) => !item.phone);

/** "More" in the bottom bar: the pages behind it, with their waiting counts added up. */
function MoreButton({ counts, currentId }: Readonly<ListProps>): ReactNode {
  const [open, setOpen] = useState(false);
  const count = BEHIND_MORE.reduce((sum, item) => sum + countOf(item, counts), 0);
  const inMore = BEHIND_MORE.some((item) => item.id === currentId);
  return (
    <>
      <button
        type="button"
        className={styles["item"]}
        aria-haspopup="dialog"
        aria-current={inMore ? "page" : undefined}
        aria-label={withCount("More", count) ?? "More"}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Ellipsis aria-hidden="true" strokeWidth={2.2} />
        <span>More</span>
        <Count value={count} />
      </button>
      <MoreSheet open={open} onOpenChange={setOpen} counts={counts} currentId={currentId} />
    </>
  );
}

/** Below 1100 px: four pages and More in a bar at the bottom, by the thumb. */
function BarList({ counts, currentId }: Readonly<ListProps>): ReactNode {
  const [attach, markerStyle] = useMarker(currentId);
  return (
    <ul className={styles["bar"]} ref={attach}>
      <li aria-hidden="true" className={styles["marker"]} style={markerStyle} />
      {ADMIN_MENU.filter((item) => item.phone).map((item) => (
        <li key={item.id}>
          <MenuLink item={item} counts={counts} current={item.id === currentId} short />
        </li>
      ))}
      <li>
        <MoreButton counts={counts} currentId={currentId} />
      </li>
    </ul>
  );
}

export function AdminMenu({ counts }: Readonly<{ counts: AdminCounts }>): ReactNode {
  const currentId = menuItemFor(usePathname())?.id;
  return (
    <nav className={styles["menu"]} aria-label="Admin menu">
      <SideList counts={counts} currentId={currentId} />
      <BarList counts={counts} currentId={currentId} />
    </nav>
  );
}
