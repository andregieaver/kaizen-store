"use server";

import { adminLangOf } from "@/lib/admin-lang";
import { navWord } from "@/lib/admin-nav-words";
import { PLATFORM_FINDER_WORDS } from "@/lib/admin-words/platform-finder";
import { recordQuery } from "@/lib/finder-records";
import { finderAnswer, finderResults, type FinderGroup } from "@/lib/page-finder";
import { platformRecordGroups } from "@/lib/platform-finder";
import { requirePlatform } from "@/server/auth";
import { storeBillingPage } from "@/server/billing";
import { log } from "@/server/log";
import { platformCustomerPage } from "@/server/platform-customers";

/**
 * The page finder's search on the platform (admin redesign round 1): Kaizena Flow's own pages, then (code review 2.1) the stores and the
 * customers that match, read as the Stores and Customers lists read them, five of each, for anyone on its team (every role reads both lists,
 * D510; the finder changes nothing). A failed read of the records still answers with the pages.
 */
export async function findPlatformPagesAction(query: string): Promise<FinderGroup[]> {
  const account = await requirePlatform("home", "read");
  const lang = adminLangOf(account.adminLocale);
  const asked = String(query ?? "");
  const pages = finderResults("platform", asked, { lang }).map((item) => ({ ...item, group: navWord(lang, item.group) }));
  const q = recordQuery(asked);
  if (!q) return finderAnswer(pages);
  try {
    const [stores, customers] = await Promise.all([storeBillingPage({ q: q.text, limit: 5 }), platformCustomerPage({ q: q.text, limit: 5 })]);
    const w = PLATFORM_FINDER_WORDS[lang];
    return finderAnswer(pages, platformRecordGroups({ stores: stores.rows, accounts: customers.rows }, { closed: w.storeClosed, noPlan: w.noPlan }));
  } catch (error) {
    log("error", "finder.records_failed", { accountId: account.id, level: "platform" }, error);
    return finderAnswer(pages);
  }
}
