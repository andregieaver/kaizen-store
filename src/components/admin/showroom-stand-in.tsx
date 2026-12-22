"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { useAdminText } from "@/components/admin/admin-text";
import { useBuyingState } from "@/components/buying-state";
import { ShowroomStill } from "@/components/showroom-still";
import { fillWords } from "@/lib/admin-fill";
import { blockDates, doorDates } from "@/lib/buying-dates";
import type { GridData } from "@/lib/content-grid";
import type { ShowroomMessages } from "@/lib/messages/en-showroom";
import type { ShowroomBlock } from "@/lib/page-content";
import { showroomPassage } from "@/lib/showroom";
import { showroomList } from "@/lib/showroom-choices";
import { SHOWROOM_CSS } from "@/lib/showroom-css";

import { GridPreview } from "./lazy/builder-fields";
import type { GridContext } from "./page-builder";

/**
 * A showroom's own words in a hand-written language of the site, each a chunk of its own fetched when a canvas first needs it, as
 * `useSiteWords()` fetches a whole language (`site-words.ts`): the admin's scripts hold no storefront language. A language translated by
 * AI has no module and previews in English.
 */
const SITE_WORDS = {
  en: () => import("@/lib/messages/en-showroom").then((m) => m.enShowroom),
  nb: () => import("@/lib/messages/nb-showroom").then((m) => m.nbShowroom),
  sv: () => import("@/lib/messages/sv-showroom").then((m) => m.svShowroom),
  da: () => import("@/lib/messages/da-showroom").then((m) => m.daShowroom),
} satisfies Record<string, () => Promise<ShowroomMessages>>;
type SiteLanguage = keyof typeof SITE_WORDS;

const languageOf = (lang: string): SiteLanguage => (lang === "nb" || lang === "sv" || lang === "da" ? lang : "en");
const arrived = new Map<SiteLanguage, ShowroomMessages>();

/** A language's showroom words as already fetched, so a canvas drawn on its own (a unit test's `renderToStaticMarkup()`) reads them at once. */
export function settleShowroomSiteWords(lang: string, words: ShowroomMessages): void {
  arrived.set(languageOf(lang), words);
}

/** The showroom's words in the page's language: null until they arrive, and for a language not known yet (the works have not come). */
function useShowroomSiteWords(lang: string | null): ShowroomMessages | null {
  const key = lang === null ? null : languageOf(lang);
  const [late, setLate] = useState<{ key: SiteLanguage; words: ShowroomMessages } | null>(null);
  useEffect(() => {
    if (key === null || arrived.has(key)) return;
    let current = true;
    SITE_WORDS[key]().then(
      (words) => {
        arrived.set(key, words);
        if (current) setLate({ key, words });
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [key]);
  if (key === null) return null;
  return arrived.get(key) ?? (late?.key === key ? late.words : null);
}

/**
 * A showroom on the canvas (D1047): the still picture the site shows where the room opens, in the look the owner chose, with the first of
 * the works its settings choose and the heading, words and button a visitor reads, in the page's language, so the owner sees the page's
 * shape without loading 3D. The works are asked of the server as a product grid's are (`gridPreview`, by the showroom's own list), again
 * only when what hangs changes, not how the room looks. Nothing here opens the room: that is the site's. The dates the works can be bought
 * between (D1053) are said under the words as the site's door says them.
 *
 * It has no admin words of its own (the builder's first scripts carry none for a component few pages hold): its notes are the builder's,
 * and what a visitor reads is the site's. In a store whose account does not have the extension the site shows the works as a grid, so
 * the canvas draws that grid; the settings say what opens the room.
 */
export function ShowroomStandIn({ block, grid }: { block: ShowroomBlock; grid: GridContext }) {
  const w = useAdminText("builder");
  const own = grid.owner !== null;
  const open = !own || grid.showroom === true;
  // On Kaizena Flow's own pages a showroom hangs a chosen store's works: until one is chosen there is nothing to ask for.
  const chosen = own || block.from !== undefined;
  const key = JSON.stringify([block.categories, block.tags, block.sort, block.limit, block.from ?? null]);
  const [result, setResult] = useState<{ key: string; data: GridData | { problem: string } } | null>(null);
  const load = useEffectEvent((forKey: string) => {
    if (!chosen || !open) return;
    void grid.actions.gridPreview(showroomList(block, own, false), grid.pageId).then((data) => setResult({ key: forKey, data }));
  });
  useEffect(() => load(key), [key]);
  const site = useShowroomSiteWords(result && !("problem" in result.data) ? result.data.lang : null);
  // The dates the works can be bought between (D1053), said as the site's door says them now, by this browser's clock.
  const dates = own && grid.timeZone ? blockDates(block) : null;
  const buying = useBuyingState(dates);

  if (!open) return <GridPreview block={showroomList(block, own, false)} grid={grid} lang={undefined} />;
  const note = (text: string) => <p className="rounded-md bg-sunken p-3 text-sm text-muted">{text}</p>;
  if (!chosen) return note(`${w.blockNames.showroom}: ${grid.stores.length === 0 ? w.grid.noStore : w.grid.chooseStore}`);
  const data = result?.data;
  if (data && "problem" in data) return note(`${w.blockNames.showroom}: ${data.problem}`);
  const works = (data?.items ?? []).flatMap((item) => (item.image ? [{ key: item.id, url: item.image.url, aspect: null }] : []));
  if (data && works.length === 0) return note(w.emptyBlock.showroom);
  const title = block.title.trim() || site?.title;
  const text = block.text.trim() || site?.text;
  const twoRooms = showroomPassage(block.look, works.length) !== "none";
  const said = dates && buying && site && data && grid.timeZone ? doorDates(dates, site, data.locale, grid.timeZone)[buying] : "";
  return (
    // Until the works come, the room's own wall, empty: the look shows at once and nothing jumps when they hang.
    <div className={result && result.key !== key ? "opacity-60 transition-opacity" : undefined} aria-busy={!data || undefined} data-showroom-stand-in="">
      <style href="kf-showroom" precedence="medium">
        {SHOWROOM_CSS}
      </style>
      <div className="kfs">
        <ShowroomStill look={block.look} works={works} eager />
        <div className="kfs-words">
          {site && works.length > 0 && <p className="kfs-count">{fillWords(twoRooms ? site.twoRooms : works.length === 1 ? site.workOne : site.workMany, { n: works.length })}</p>}
          {title && <p className="kfs-title font-heading">{title}</p>}
          {text && <p className="kfs-text">{text}</p>}
          {said && <p className="kfs-dates">{said}</p>}
          {site && (
            <span aria-hidden className="button-primary kfs-enter">
              {site.enter}
            </span>
          )}
          {/* The list switched off (D1077): the door's link to it stands where a visitor finds it. */}
          {site && block.list === false && (
            <span aria-hidden className="kfs-aslist">
              {site.listOpen}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
