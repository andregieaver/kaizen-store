import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { extensionLife, storeExtensionOn } from "@/lib/extensions";

import { getOpenStore, storeSlugOf, storeTag } from "./stores";

/**
 * Whether a store's Christmas calendars open on its site (D1065): while its account has the Christmas calendar extension. Without it a
 * calendar draws nothing and its doors answer nothing; the page keeps it, and it is back as the extension is. Cached with the store's tag,
 * and no longer than the extension lasts when it stops by date (`extensionLife()`).
 */
export async function adventOpen(storeId: string): Promise<boolean> {
  "use cache";
  const slug = await storeSlugOf(storeId);
  const store = slug ? await getOpenStore(slug) : null;
  if (slug) cacheTag(storeTag(slug));
  if (!store || !storeExtensionOn(store, "advent")) {
    // By date an extension only stops: it starts by a write, which refreshes the store's tag.
    cacheLife("tagged");
    return false;
  }
  // Kept until the store's tag is refreshed, or no longer than the extension lasts when it stops by date.
  const until = extensionLife(store.extensionFacts, "advent");
  if (until) cacheLife(until);
  else cacheLife("tagged");
  return true;
}
