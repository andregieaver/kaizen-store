/**
 * inRiver's mapping in the admin's words (D925): a target as the page and the product's note say it. Pure; the words are the caller's
 * (`INRIVER_WORDS[lang]`).
 */
import { fillWords } from "./admin-fill";
import type { InriverMessages } from "./admin-messages/inriver.en";
import { parseTargetId, targetId, type Target } from "./field-mapping";

/** A target in the page's words. */
export function targetWords(w: InriverMessages, target: Target): string {
  if (target.kind === "field") return fillWords(w.fieldTarget, { name: target.name });
  if (target.kind === "price") return fillWords(w.priceTarget, { market: target.market });
  return w.targets[targetId(target) as keyof InriverMessages["targets"]] ?? targetId(target);
}

/** A target id (`text:title`, `field:product:Care`, or a product's `pictures` and `categories`) in the page's words. */
export function targetIdWords(w: InriverMessages, id: string): string {
  if (id === "pictures") return w.pictures;
  if (id === "categories") return w.targets.categories;
  const target = parseTargetId(id);
  return target ? targetWords(w, target) : id;
}
