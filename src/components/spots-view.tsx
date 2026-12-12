"use client";

import type { CSSProperties } from "react";

import type { SpotsBlock } from "@/lib/page-content";
import { SPOTS_CSS, spotIds, type SpotCard } from "@/lib/spots";

import { usePageLanguage } from "./page-language";
import { SizedPicture } from "./sized-picture";

/** Its words in the hand-written languages, loaded with the part only (any other language reads the English). */
const WORDS: Record<string, { see: string; close: string }> = {
  en: { see: "See the product", close: "Close" },
  nb: { see: "Se produktet", close: "Lukk" },
  sv: { see: "Se produkten", close: "Stäng" },
  da: { see: "Se produktet", close: "Luk" },
};

/**
 * A shoppable picture (D964) on the site and in the builder's canvas: the picture, a spot at each of the owner's places, and each spot's
 * card, a popover the spot opens (`SPOTS_CSS`). A product spot shows its card from `cards` (the product's name, price, picture and page,
 * read on the server); one without a card (the product is gone, or the site sells nothing) is not drawn. A note shows its title, words
 * and link. The spot's name is the card's title, so a screen reader hears what it opens.
 */
export function SpotsView({ block, cards = {} }: { block: SpotsBlock; cards?: Record<string, SpotCard> }) {
  const lang = usePageLanguage();
  const w = Object.hasOwn(WORDS, lang) ? WORDS[lang] : WORDS.en;
  const image = block.image;
  if (!image) return null;
  const shown = block.spots.flatMap((spot) => {
    const card = spot.productId ? cards[spot.id] : undefined;
    if (spot.productId && !card) return [];
    const title = card?.name ?? spot.title.trim();
    if (!title && !spot.text.trim()) return [];
    return [{ spot, card, title }];
  });
  return (
    <div data-spots="">
      <style href="kz-spots" precedence="parts">
        {SPOTS_CSS}
      </style>
      <SizedPicture
        url={image.url}
        small={image.small}
        medium={image.medium}
        width={image.width}
        height={image.height}
        sizes="100vw"
        alt={image.alt}
        className="kz-sp-pic"
      />
      {shown.map(({ spot, card, title }, index) => {
        const ids = spotIds(block.id, spot.id);
        const href = card?.href ?? spot.href?.trim();
        return (
          <div key={spot.id}>
            <button
              type="button"
              popoverTarget={ids.popover}
              aria-label={title || `${index + 1}`}
              className="kz-sp-dot"
              style={{ left: `${spot.x}%`, top: `${spot.y}%`, anchorName: ids.anchor } as CSSProperties}
            />
            <div id={ids.popover} popover="auto" className="kz-sp-card bg-background text-foreground" style={{ positionAnchor: ids.anchor } as CSSProperties}>
              <div className="flex gap-3">
                {card?.picture && (
                  // eslint-disable-next-line @next/next/no-img-element -- the product's own small picture
                  <img src={card.picture.url} alt="" width={64} height={64} loading="lazy" className="size-16 shrink-0 rounded-md object-cover" />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  {title && (
                    <p data-kz-text="title" className="font-semibold text-balance">
                      {title}
                    </p>
                  )}
                  {card?.price && (
                    <p data-kz-text="title" className="text-sm">
                      {card.price}
                    </p>
                  )}
                  {!card && spot.text.trim() && (
                    <p data-kz-text="body" className="whitespace-pre-line text-sm text-muted [overflow-wrap:anywhere]">
                      {spot.text}
                    </p>
                  )}
                </div>
                <button type="button" popoverTarget={ids.popover} popoverTargetAction="hide" aria-label={w.close} className="-mt-1 -mr-2 size-8 shrink-0 rounded-pill text-muted hover:bg-surface">
                  <span aria-hidden>×</span>
                </button>
              </div>
              {href && (
                <a href={href} className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-pill button-primary px-4 text-sm font-medium">
                  {card ? w.see : spot.title.trim() || href}
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
