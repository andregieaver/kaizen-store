"use client";

import { useAdminText } from "@/components/admin/admin-text";
import { fillWords } from "@/lib/admin-fill";
import type { ExtensionsBlock } from "@/lib/page-content";

/** The Extensions block's stand-in on the canvas and its tile in the builder's list (D748 E8); its settings are in `extensions-block-fields.tsx`, loaded on a press. */

/** The block on the canvas: what it will draw, in words. */
export function ExtensionsStandIn({ block }: { block: ExtensionsBlock }) {
  const w = useAdminText("builder").extensions;
  const pw = useAdminText("builder").plans;
  const parts = [
    block.currency ? fillWords(w.pricesIn, { currency: block.currency }) : w.mainCurrency,
    block.switcher ? pw.switchPrices : block.interval === "month" ? pw.monthlyPrices : block.interval === "year" ? pw.yearlyPrices : pw.bothPrices,
    ...(block.decimals === "hide_whole" ? [w.wholePrices] : []),
    ...(block.highlightId ? [w.oneRecommended] : []),
    ...(block.comparison ? [pw.withComparison] : []),
    block.bundles === false ? w.withoutBundles : w.withBundles,
    ...(block.hide && block.hide.length > 0 ? [fillWords(w.hiddenCount, { count: block.hide.length })] : []),
  ];
  return (
    <div className="rounded-md border border-dashed border-edge bg-sunken p-4 text-sm">
      <p className="font-medium">{w.title}</p>
      <p className="text-xs text-muted">{fillWords(w.cards, { parts: parts.join(", ") })}</p>
    </div>
  );
}

/** The block's tile in the builder's list: a card with a plus, for something added to a plan. */
export function ExtensionsIcon() {
  return (
    <span aria-hidden className="flex h-9 items-center justify-center rounded-sm bg-inverse text-inverse-ink">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="8" height="8" rx="1" />
        <rect x="3" y="13" width="8" height="8" rx="1" />
        <rect x="13" y="13" width="8" height="8" rx="1" />
        <path d="M17 3v8M13 7h8" />
      </svg>
    </span>
  );
}
