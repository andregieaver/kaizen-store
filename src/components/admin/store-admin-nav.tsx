"use client";

import { useLinkStatus } from "next/link";
import { AdminLink } from "./ui/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { fillWords } from "@/lib/admin-fill";
import { hiddenIn, shownIn } from "@/lib/admin-view";
import { currentIndex, placeIndex } from "@/lib/nav-current";

import { useAdminText } from "./admin-text";
import { BasicViewHint, useAdminView } from "./admin-view";
import { NavIcon, type NavIconName } from "./nav-icons";

/**
 * The store admin's navigation (D39): the main sections as tabs along the
 * header, and the store's settings grouped in a sidebar (the slide-out menu
 * on phones). The section the page is inside is marked among the tabs, and the
 * page among the sidebar's links: in each list one link only, the one whose
 * address the page is deepest inside (code review step 2.2, D873).
 */

export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
  /** A count to show beside it, such as requests waiting. */
  badge?: number;
  /** An icon before the label (D144). */
  icon?: NavIconName;
  /** Other addresses that are inside this section (a tab whose pages live at addresses of their own); an `exact` one is marked on these too, but not below its own address. */
  also?: string[];
  /** The section whose sidebar's addresses are inside it (`NavArea.section`), for a tab sent without `also` (bloat review step 2.28). */
  section?: string;
  /** Drawn at the foot of the rail rather than with the others (Settings, docs/admin-style.md 5.3). */
  foot?: boolean;
  /** Left out of the Basic view (D454) unless it is the page being viewed. */
  advanced?: boolean;
  /** The level's Home tab: a page there has no section, so its header shows no section's word (D873). */
  home?: true;
};
/**
 * A sidebar's group; `sections` is the level's tabs as a group of the phone's menu, marked by section apart from the pages (D873). A group
 * sent without a heading is its section's only one, named by the section's tab (`useAreaGroups()`).
 */
export type NavGroup = { heading?: string; items: NavItem[]; sections?: true };

/**
 * Which of `links`, one list (the level's tabs, or a sidebar's pages), is the page being viewed or the section it is inside: only the one
 * whose address the page is deepest inside (`currentIndex()`, D873), so Draft orders lights alone, not Orders with it. A tab that names its
 * `section` and no `also` is inside the addresses of that section's sidebar in `areas` (the store's menu sends each address once, bloat
 * review step 2.28).
 */
export function useIsCurrent(links: readonly NavItem[], areas: readonly NavArea[] = []) {
  const current = links[currentIndex(usePathname(), links, areas)];
  return (item: NavItem) => item === current;
}

/**
 * A level's sidebar that depends on the section being viewed (D144): the groups of the area whose addresses the page is deepest
 * inside (`placeIndex()`), or none (the area has no sidebar). `prefixes` are the area's addresses; `exact` ones match only themselves.
 */
export type NavArea = { prefixes: string[]; exact?: string[]; groups: NavGroup[]; /** The key a tab names it by (`NavItem.section`). */ section?: string };

export function useAreaGroups(areas: NavArea[], fallback: NavGroup[], tabs: readonly NavItem[] = []): NavGroup[] {
  const area = areas[placeIndex(usePathname(), areas)];
  if (!area) return fallback;
  const named = tabs.find((tab) => tab.section !== undefined && tab.section === area.section)?.label;
  return named ? area.groups.map((group) => (group.heading === undefined ? { ...group, heading: named } : group)) : area.groups;
}

/**
 * The sidebar of the section being viewed; nothing, not even its room, where the section has none. On a section's page of cards the cards
 * say what Basic leaves out (D454), so the sidebar beside them does not say it again.
 */
export function AreaSidebar({ areas, fallback, label, railed = false, tabs }: { areas: NavArea[]; fallback: NavGroup[]; label: string; railed?: boolean; tabs?: NavItem[] }) {
  const groups = useAreaGroups(areas, fallback, tabs);
  const pathname = usePathname();
  const onHub = areas.some((a) => (a.exact ?? []).includes(pathname));
  if (groups.length === 0) return null;
  // Beside the rail there is no sticky header above it, so it keeps to the top of the screen.
  return (
    <aside className={`hidden w-52 shrink-0 lg:block ${railed ? "pt-2 pb-8" : "py-8"}`}>
      <div className={`sticky ${railed ? "top-6" : "top-32"}`}>
        <StoreSidebar groups={groups} label={label} hint={!onHub} />
      </div>
    </aside>
  );
}

/**
 * The section's pages as a row in the top bar, for a tool drawn in the `workspace` layout (docs/admin-style.md 6.3), which has no
 * room for the sidebar beside it: the support inbox's Requests, Reports, Saved replies and Settings. From `lg` up; the slide-out menu
 * has them on smaller screens.
 */
export function AreaLinks({ areas, fallback, label, tabs }: { areas: NavArea[]; fallback: NavGroup[]; label: string; tabs?: NavItem[] }) {
  const groups = useAreaGroups(areas, fallback, tabs);
  const all = groups.flatMap((group) => group.items);
  const isCurrent = useIsCurrent(all);
  const { view } = useAdminView();
  const items = all.filter((item) => shownIn(view, item, isCurrent(item)));
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className="hidden min-w-0 overflow-x-auto [scrollbar-width:none] lg:block [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max gap-1">
        {items.map((item) => (
          <li key={item.href}>
            <AdminLink
              href={item.href}
              aria-current={isCurrent(item) ? "page" : undefined}
              className="relative flex h-9 items-center rounded-pill px-3 text-body text-ink-2 hover:bg-card hover:text-ink aria-[current=page]:bg-card aria-[current=page]:text-body-strong aria-[current=page]:text-ink"
            >
              {item.icon && <NavIcon name={item.icon} className="mr-1.5 size-4" />}
              {item.label}
              <Badge count={item.badge} />
              <LinkPending />
            </AdminLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The slide-out menu on phones (code review step 2.7, FN10): the level's sections as a row of icons at its top, which scrolls sideways,
 * and below it only the pages of the section being viewed, so a phone no longer scrolls through every section and then its 40 pages.
 */
export function AreaMenu({ tabs, areas, fallback, label, footer }: { tabs: NavItem[]; areas: NavArea[]; fallback: NavGroup[]; label: string; footer?: ReactNode }) {
  const groups = useAreaGroups(areas, fallback, tabs);
  const sections = useAdminText("shell").frame.sections;
  return (
    <>
      {tabs.length > 0 && <SectionRow items={tabs} label={sections} areas={areas} />}
      <StoreSidebar groups={groups} label={label} />
      {footer}
    </>
  );
}

/**
 * The phone menu's row of sections: each an icon over its name, the one the page is inside marked (D873). In the Basic view (D454) the
 * Advanced sections are left out, but for the one being viewed. `data-section-row` is for the tests.
 */
function SectionRow({ items, label, areas }: { items: NavItem[]; label: string; areas: NavArea[] }) {
  const isCurrent = useIsCurrent(items, areas);
  const { view } = useAdminView();
  const shown = items.filter((item) => shownIn(view, item, isCurrent(item)));
  return (
    <nav aria-label={label} data-section-row className="-mx-4 -mt-2 overflow-x-auto border-b border-line pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* The links' look is written once, on the list: every byte here is in each admin page's document (admin-handed.baseline.json). */}
      <ul className="flex min-w-max gap-1 px-3 text-[11px] leading-tight text-ink-2 [&_a]:flex [&_a]:min-h-16 [&_a]:w-18 [&_a]:flex-col [&_a]:items-center [&_a]:justify-center [&_a]:gap-1 [&_a]:rounded-card [&_a]:px-1 [&_a]:text-center [&_a:hover]:bg-sunken [&_[aria-current]]:bg-sunken [&_[aria-current]]:font-medium [&_[aria-current]]:text-ink">
        {shown.map((item) => (
          <li key={item.href}>
            <AdminLink
              href={item.href}
              aria-current={isCurrent(item) ? "page" : undefined}
              className="relative"
            >
              {item.icon && <NavIcon name={item.icon} className="size-5" />}
              {item.label}
              <Badge count={item.badge} />
              <LinkPending />
            </AdminLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The main sections, as tabs under the store's name; they scroll sideways on narrow screens. */
export function StoreTabs({ items, label, areas }: { items: NavItem[]; label: string; areas?: NavArea[] }) {
  const isCurrent = useIsCurrent(items, areas);
  return (
    <nav aria-label={label} className="-mb-px overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max gap-1">
        {items.map((item) => (
          <li key={item.href}>
            <AdminLink
              href={item.href}
              aria-current={isCurrent(item) ? "page" : undefined}
              className="relative flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm text-muted hover:text-ink aria-[current=page]:border-brand aria-[current=page]:font-medium aria-[current=page]:text-ink"
            >
              {item.icon && <NavIcon name={item.icon} className="mr-1.5 size-4" />}
              {item.label}
              <Badge count={item.badge} />
              <LinkPending />
            </AdminLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * That a pressed link is on its way (code review FS1): a thin bar along the link's foot while its page loads, always drawn and only
 * shown, so nothing moves. The page's own outline (`loading.tsx`) follows once the address changes; this answers the press itself, for
 * a page that was not fetched ahead. Its link is `relative`. `data-pending` is for the tests.
 */
export function LinkPending({ className = "inset-x-3 bottom-1" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending || undefined}
      className={`pointer-events-none absolute h-0.5 rounded-pill bg-brand opacity-0 transition-opacity delay-100 data-pending:opacity-100 motion-safe:data-pending:animate-pulse ${className}`}
    />
  );
}

/**
 * The phone's bottom bar (admin redesign round 1): under `md`, where the rail is not drawn, the level's first four sections sit at the foot
 * of the screen within a thumb's reach, each an icon over its name, and More opens the slide-out menu with everything else. It is drawn by
 * the frame in the `rail` layout only, and not in the `focus` layout. A page with a bar of its own at the foot of the screen (the page
 * editor's Save, View page and Duplicate; the navigation editor's Save) marks it `data-bottom-bar`, and this bar steps aside for it.
 */
export function PhoneTabBar({ items, label, more, areas }: { items: NavItem[]; label: string; more: string; areas?: NavArea[] }) {
  const isCurrent = useIsCurrent(items, areas);
  const waiting = useAdminText("shell").frame.waiting;
  const shown = items.filter((item) => !item.foot).slice(0, 4);
  return (
    <nav
      aria-label={label}
      data-phone-tabs
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-[20px] bg-rail px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden [body:has([data-bottom-bar])_&]:hidden"
    >
      <ul className="grid grid-cols-5">
        {shown.map((item) => (
          <li key={item.href}>
            <AdminLink
              href={item.href}
              aria-current={isCurrent(item) ? "page" : undefined}
              className="relative flex min-h-12 flex-col items-center justify-center gap-1 text-[11px] text-rail-icon aria-[current=page]:text-brand"
            >
              {item.icon && <NavIcon name={item.icon} className="size-[22px]" />}
              <span className="max-w-full truncate px-1">{item.label}</span>
              {item.badge ? (
                <>
                  <span aria-hidden className="absolute top-0 right-[calc(50%-22px)] min-w-[18px] rounded-pill bg-brand px-1 text-center text-[10px] leading-[18px] text-brand-ink tabular-nums">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                  <span className="sr-only">{fillWords(waiting, { count: item.badge })}</span>
                </>
              ) : null}
            </AdminLink>
          </li>
        ))}
        <li>
          <button
            type="button"
            data-open-menu
            aria-haspopup="dialog"
            className="flex min-h-12 w-full flex-col items-center justify-center gap-1 text-[11px] text-rail-icon"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            {more}
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** A small count beside a link's label, read out as what it counts in the account's language ("3 waiting", D873). */
function Badge({ count }: { count?: number }) {
  const waiting = useAdminText("shell").frame.waiting;
  if (!count) return null;
  return (
    <span className="ml-1.5 rounded-full bg-brand px-1.5 py-0.5 text-xs leading-none text-brand-ink">
      <span aria-hidden>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{fillWords(waiting, { count })}</span>
    </span>
  );
}

/**
 * The store's settings in groups, each under its heading. In the Basic view (D454) the links marked `advanced` are left out, but for the
 * page being viewed; a group with none left is not drawn, and the foot says how many more Advanced has: one line, which is the press that shows them (D938).
 */
export function StoreSidebar({ groups, label, hint = true, areas }: { groups: NavGroup[]; label: string; hint?: boolean; areas?: NavArea[] }) {
  // The phone's menu holds the level's sections and the section's pages: one marked among each (D873), as the rail and the sidebar mark them.
  const isSection = useIsCurrent(groups.filter((group) => group.sections).flatMap((group) => group.items), areas);
  const isPage = useIsCurrent(groups.filter((group) => !group.sections).flatMap((group) => group.items));
  const isCurrent = (item: NavItem) => isSection(item) || isPage(item);
  const { view } = useAdminView();
  const shown = groups.map((group) => ({ ...group, items: group.items.filter((item) => shownIn(view, item, isCurrent(item))) })).filter((group) => group.items.length > 0);
  const hidden = hiddenIn(
    view,
    groups.flatMap((group) => group.items),
    isCurrent,
  );
  return (
    <nav aria-label={label} className="flex flex-col gap-6">
      {shown.map((group, index) => (
        <div key={group.heading ?? index}>
          {group.heading && <h2 className="mb-1 px-3 text-eyebrow text-muted uppercase">{group.heading}</h2>}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <AdminLink
                  href={item.href}
                  aria-current={isCurrent(item) ? "page" : undefined}
                  className="relative flex min-h-10 items-center rounded-pill px-3 text-sm hover:bg-sunken aria-[current=page]:bg-sunken aria-[current=page]:font-medium"
                >
                  {item.icon && <NavIcon name={item.icon} className="mr-2 size-4 text-ink-2" />}
                  {item.label}
                  <Badge count={item.badge} />
                  <LinkPending />
                </AdminLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {hint && hidden > 0 && <BasicViewHint hidden={hidden} />}
    </nav>
  );
}
