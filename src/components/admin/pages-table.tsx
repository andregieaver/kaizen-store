"use client";

import type { PageSummary } from "@/server/pages";
import { adminDate } from "@/lib/admin-date";
import type { DuplicateResult } from "@/lib/page-duplicate";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS } from "@/lib/admin-lang";
import { lockFacts, type LockResult } from "@/lib/lock-results";
import type { ScheduleChip } from "@/lib/page-schedules";

import { useAdminLang, useAdminText } from "./admin-text";

import { DuplicateButton } from "./duplicate-button";
import { buttonClass, ButtonLink } from "@/components/admin/ui/button";
import { Card } from "@/components/admin/ui/card";
import { Chip } from "@/components/admin/ui/chip";
import { List, ListRow, RowActions, RowFact, RowLead } from "@/components/admin/ui/list";


/** Where a page is on the site: its own address, or the place's it was chosen for (empty where the place has none, such as the 404 page). */
const viewPath = (slug: string, place: { address: string } | undefined) => (place ? place.address : `/${slug}`);

/**
 * An owner's pages (D42, D53): Kaizen's or a store's, each with its address,
 * whether it is on the site, and links to edit and view it.
 */
export function PagesTable({
  pages,
  adminBase,
  siteBase,
  frontPageId = null,
  productsPageId = null,
  placed = {},
  schedules = {},
  locks = {},
  duplicate,
  timeZone,
}: {
  pages: PageSummary[];
  adminBase: string;
  siteBase: string;
  /** A store's front page (D54), marked in the list. */
  frontPageId?: string | null;
  /** A store's All products page (D83), marked in the list. */
  productsPageId?: string | null;
  /** Kaizen's pages with a place of their own (D143), by page id: the place's name and address, which the page is at instead of its own. */
  placed?: Record<string, { name: string; address: string }>;
  /** What is scheduled for each page or did not happen (D340), by page id. */
  schedules?: Record<string, ScheduleChip>;
  /** Each published locked page's key and its last 30 days (D988), by page id. */
  locks?: Record<string, LockResult>;
  /** Makes a copy as a draft (D126), bound to the owner and kind of page; without it the list offers no Duplicate. */
  duplicate?: (id: string) => Promise<DuplicateResult>;
  /** The time zone its dates are read in: the store's, or the platform's on Kaizena Flow's own pages (D786). */
  timeZone: string;
}) {
  const w = useAdminText("websiteList").list;
  const lang = useAdminLang();
  return (
        <Card compact>
          <List label={w.pages}>
            {pages.map((page) => (
              <ListRow key={page.id}>
                <RowLead
                  avatar={
                    page.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail
                      <img src={page.thumbnail} alt="" className="size-10 shrink-0 rounded object-cover" />
                    ) : (
                      <span aria-hidden className="size-10 shrink-0 rounded bg-sunken" />
                    )
                  }
                  title={page.title || w.untitled}
                  href={`${adminBase}/${page.id}`}
                  sub={
                    <span className="block truncate">
                      {page.id === frontPageId
                        ? fillWords(w.frontPage, { address: siteBase })
                        : page.id === productsPageId
                          ? fillWords(w.productsPage, { address: `${siteBase}/products` })
                          : placed[page.id]
                            ? `${placed[page.id].name}${placed[page.id].address ? ` · ${siteBase}${placed[page.id].address}` : ""}`
                            : `${siteBase}/${page.slug}`}
                    </span>
                  }
                />
                {locks[page.id] && (
                  <RowFact className="hidden lg:block" sub={lockFacts(locks[page.id], w.lock, ADMIN_LANG_FACTS[lang].locale)}>
                    <span data-lock-result="">{w.lock[locks[page.id].kind]}</span>
                  </RowFact>
                )}
                <RowFact className="hidden md:block" sub={`${page.searchEngines ? w.searchListed : w.searchNotListed} · ${page.aiAssistants ? w.aiOpen : w.aiClosed}`}>
                  {fillWords(w.changed, { date: adminDate(timeZone, page.updatedAt, "dayTime", lang) })}
                </RowFact>
                <Chip signal={page.state === "draft" ? "neutral" : page.state === "changed" ? "warning" : "positive"} dot>
                  {w.states[page.state]}
                </Chip>
                {schedules[page.id] && <ScheduleChipView chip={schedules[page.id]} />}
                <RowActions>
                  <ButtonLink href={`${adminBase}/${page.id}`} kind="quiet" size="dense">
                    {w.edit}<span className="sr-only"> {page.title}</span>
                  </ButtonLink>
                  {page.state !== "draft" && viewPath(page.slug, placed[page.id]) !== "" && (
                    <a href={`${siteBase}${viewPath(page.slug, placed[page.id])}`} target="_blank" rel="noopener" className={buttonClass("quiet", "dense")}>
                      {w.view}<span className="sr-only"> {page.title}</span>
                    </a>
                  )}
                  {duplicate && <DuplicateButton id={page.id} title={page.title} adminBase={adminBase} duplicate={duplicate} />}
                </RowActions>
              </ListRow>
            ))}
          </List>
        </Card>
  );
}

/** A page's or theme's schedule in a list (D340): what happens next, or what did not happen with why. */
export function ScheduleChipView({ chip }: { chip: ScheduleChip }) {
  return (
    <span className="flex flex-col items-start gap-0.5" data-schedule-chip={chip.signal}>
      <Chip signal={chip.signal}>{chip.text}</Chip>
      {chip.detail && <span className="max-w-64 text-caption text-muted">{chip.detail}</span>}
    </span>
  );
}
