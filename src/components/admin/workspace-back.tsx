"use client";

import { ChevronLeft } from "lucide-react";
import { usePathname } from "next/navigation";

import type { NavLink } from "@/lib/nav-current";

import { LinkPending, type NavArea, type NavGroup, type NavItem } from "./store-admin-nav";
import { ButtonLink } from "./ui/button";

/**
 * Where a tool drawn in the `workspace` layout leads back to (it has no sidebar): the link whose address is the nearest one above `path`
 * (`/pages/{id}` to Pages, `/analytics/recordings/{id}` to Recordings), or -1, also where `path` is a link of the menu itself (Media).
 */
export function backIndex(path: string, links: readonly NavLink[]): number {
  const at = (link: NavLink) => link.href.split("?")[0];
  if (links.some((link) => at(link) === path)) return -1;
  for (let end = path.lastIndexOf("/"); end > 0; end = path.lastIndexOf("/", end - 1)) {
    const found = links.findIndex((link) => at(link) === path.slice(0, end));
    if (found >= 0) return found;
  }
  return -1;
}

/**
 * The way back from a tool drawn in the `workspace` layout (the page builder, an article, a header, a recording), which has no sidebar: a
 * button at the start of the top bar, where a way back is looked for, to the menu's page above it, in the menu's words, so a page opened
 * from Pages leads back to Pages (the owner, 12 December 2026). Leaving with unsaved changes asks first, as every admin link does there.
 * Fetched only where it is drawn (`WorkspaceBack` in `store-admin-nav.tsx`), as the frame is in every screen's first scripts.
 */
export function WorkspaceBack({ tabs, areas, fallback }: { tabs: readonly NavItem[]; areas: readonly NavArea[]; fallback: readonly NavGroup[] }) {
  const path = usePathname();
  const links = [...areas.flatMap((area) => area.groups), ...fallback].flatMap((group) => group.items).concat(tabs);
  const back = links[backIndex(path, links)];
  if (!back) return null;
  return (
    <ButtonLink href={back.href} size="header" icon={<ChevronLeft aria-hidden />} data-workspace-back className="relative mr-1">
      {back.label}
      <LinkPending />
    </ButtonLink>
  );
}
