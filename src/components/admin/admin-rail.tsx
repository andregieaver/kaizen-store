"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AdminLink } from "./ui/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { fillWords } from "@/lib/admin-fill";
import { RAIL_NAMES_EVENT, railNamesShown, setRailNames } from "@/lib/admin-rail";

import { useAdminText } from "./admin-text";
import { NavIcon } from "./nav-icons";
import { LinkPending, useIsCurrent, type NavArea, type NavItem } from "./store-admin-nav";

/** Whether the rail shows its names (`<html data-rail="names">`, D262), followed as it changes; none on the server. */
function useRailNames(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener(RAIL_NAMES_EVENT, changed);
      return () => window.removeEventListener(RAIL_NAMES_EVENT, changed);
    },
    railNamesShown,
    () => false,
  );
}

/**
 * The rail (docs/admin-style.md 5.3, layout `rail`): the level's sections as 44 px icon tiles on the darkest surface, the logo at the
 * top and the items marked `foot` (Settings) at the bottom. The section being viewed is the brand's tile; each tile is named for
 * screen readers and shows its name beside it under the pointer or the keyboard. Only from `md` up: a phone has the slide-out menu.
 * On a page of the `workspace` layout (`collapseOn`, a regular expression's source) it narrows to 64 px, so a tool has the room.
 * The button at its foot widens it to show every section's name beside its icon (D262), a choice kept in the browser and set on
 * `<html>` before the page is drawn (`railNamesScript()`), which the classes follow; a workspace's narrow rail keeps to its icons.
 *
 * A tile's name under the pointer is drawn on the body, fixed beside the tile above everything (as `AdminTooltips` draws the admin's
 * tips): the rail is sticky, so a layer of its own, and a name drawn inside it went under whatever the page beside it lifts, such as
 * the builder's sidebar. The rail itself is not lifted, as the editors' bottom bars run under its foot. Escape hides the name.
 */
export function AdminRail({ items, home, label, collapseOn, areas }: { items: NavItem[]; home: { href: string; label: string }; label: string; collapseOn?: string; areas?: NavArea[] }) {
  const isCurrent = useIsCurrent(items, areas);
  const path = usePathname();
  const named = useRailNames();
  const shell = useAdminText("shell");
  const w = shell.rail;
  const collapsed = Boolean(collapseOn) && new RegExp(collapseOn as string).test(path);
  const [name, setName] = useState<{ label: string; top: number; left: number } | null>(null);
  const showName = (event: { type: string; currentTarget: HTMLElement }, label: string) => {
    if (event.type === "focus" && !event.currentTarget.matches(":focus-visible")) return;
    const box = event.currentTarget.getBoundingClientRect();
    setName({ label, top: box.top + box.height / 2, left: box.right + 12 });
  };
  const hideName = () => setName(null);
  const main = items.filter((item) => !item.foot);
  const foot = items.filter((item) => item.foot);
  const tile = (item: NavItem) => {
    const current = isCurrent(item);
    // The badge's figure as it shows it (99+ above 99), and a space before it, so the tile's name holds its visible text in order
    // (WCAG 2.5.3, axe's label-content-name-mismatch: "Support2" was not in "Support, 2 waiting"). The space draws nothing in the flex row.
    const shown = item.badge && item.badge > 99 ? "99+" : item.badge;
    const waiting = item.badge ? `, ${fillWords(shell.frame.waiting, { count: shown ?? 0 })}` : "";
    return (
      <li key={item.href}>
        <AdminLink
          href={item.href}
          aria-label={`${item.label}${waiting}`}
          aria-current={current ? "page" : undefined}
          onPointerEnter={(event) => showName(event, item.label)}
          onPointerLeave={hideName}
          onFocus={(event) => showName(event, item.label)}
          onBlur={hideName}
          onKeyDown={(event) => {
            if (event.key === "Escape") hideName();
          }}
          className={`relative flex ${collapsed ? "size-10" : "size-11 [[data-rail=names]_&]:w-full [[data-rail=names]_&]:justify-start [[data-rail=names]_&]:gap-3 [[data-rail=names]_&]:px-3"} items-center justify-center rounded-tile text-rail-icon hover:bg-[color-mix(in_srgb,var(--rail),white_8%)] hover:text-[color-mix(in_srgb,var(--rail-icon),white_45%)] aria-[current=page]:bg-brand aria-[current=page]:text-brand-ink`}
        >
          {item.icon ? <NavIcon name={item.icon} className="size-5 shrink-0" /> : <span className="text-body-strong">{item.label.slice(0, 1)}</span>}
          {!collapsed && (
            <span aria-hidden className="hidden truncate text-body-strong [[data-rail=names]_&]:inline">
              {item.label}
            </span>
          )}
          {item.badge ? " " : null}
          {item.badge ? (
            <span
              aria-hidden
              className={`absolute -top-1 -right-1 min-w-[18px] rounded-pill bg-brand px-1 text-center text-[10px] leading-[18px] font-medium text-brand-ink ring-2 ring-rail tabular-nums ${collapsed ? "" : "[[data-rail=names]_&]:static [[data-rail=names]_&]:ml-auto"}`}
            >
              {shown}
            </span>
          ) : null}
          <LinkPending className="inset-x-2 bottom-0.5" />
        </AdminLink>
      </li>
    );
  };
  // Named for what it does to the sidebar: a name with "name" in it would answer every search for a Name field. Its icon and name follow
  // `<html data-rail>` by CSS, as its width does, so they agree before the page is hydrated too (the names are the default on a wide
  // screen, D454); only the click reads the state.
  const toggleLabel = named ? w.narrowSidebar : w.widenSidebar;
  return (
    <div
      data-admin-rail
      data-collapsed={collapsed ? "" : undefined}
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col items-center bg-rail md:flex ${collapsed ? "w-16 py-4" : "w-20 py-5 [[data-rail=names]_&]:w-56 [[data-rail=names]_&]:items-stretch [[data-rail=names]_&]:px-3"}`}
    >
      <AdminLink href={home.href} aria-label={home.label} className="flex size-10 items-center justify-center rounded-tile bg-brand text-title text-brand-ink">
        <span aria-hidden>K</span>
      </AdminLink>
      <nav aria-label={label} className={`mt-8 flex flex-1 flex-col items-center justify-between ${collapsed ? "" : "[[data-rail=names]_&]:items-stretch"}`}>
        <ul className={`flex flex-col ${collapsed ? "gap-2" : "gap-3"} [@media(max-height:720px)]:gap-1`}>{main.map(tile)}</ul>
        {foot.length > 0 && <ul className="mt-3 flex flex-col gap-3">{foot.map(tile)}</ul>}
      </nav>
      {!collapsed && (
        <button
          type="button"
          onClick={() => setRailNames(!named)}
          title={toggleLabel}
          className="mt-3 flex size-11 items-center justify-center gap-3 rounded-tile text-rail-icon hover:bg-[color-mix(in_srgb,var(--rail),white_8%)] hover:text-[color-mix(in_srgb,var(--rail-icon),white_45%)] [[data-rail=names]_&]:w-full [[data-rail=names]_&]:justify-start [[data-rail=names]_&]:px-3"
        >
          <PanelLeftOpen aria-hidden className="size-5 shrink-0 [[data-rail=names]_&]:hidden" />
          <PanelLeftClose aria-hidden className="hidden size-5 shrink-0 [[data-rail=names]_&]:block" />
          <span className="sr-only [[data-rail=names]_&]:hidden">{w.widenSidebar}</span>
          <span aria-hidden className="hidden text-caption [[data-rail=names]_&]:inline">
            {w.narrow}
          </span>
          <span className="hidden [[data-rail=names]_&]:sr-only [[data-rail=names]_&]:block">{w.narrowSidebar}</span>
        </button>
      )}
      {name &&
        createPortal(
          <span
            aria-hidden
            data-rail-name
            style={{ top: name.top, left: name.left }}
            className={`pointer-events-none fixed z-[1000] -translate-y-1/2 rounded-pill bg-inverse px-2.5 py-1 text-caption whitespace-nowrap text-inverse-ink shadow-[var(--shadow-float)] ${collapsed ? "" : "[[data-rail=names]_&]:hidden"}`}
          >
            {name.label}
          </span>,
          document.body,
        )}
    </div>
  );
}
