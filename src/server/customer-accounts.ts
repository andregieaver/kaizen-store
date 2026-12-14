import "server-only";

import { sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";

import { db } from "@/db/client";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { ShippingMessages } from "@/lib/admin-messages/shipping.en";
import { FEATURES_NEEDING_ACCOUNTS, isAccountsMode, type AccountsMode } from "@/lib/customer-accounts";
import { featureOn } from "@/lib/store-features";

import { auditChange } from "./audit";
import type { Membership } from "./auth";
import { memberCan } from "./permissions";
import { storeTag } from "./stores";
import { col, typedRow } from "./typed-rows";

type Row = Record<string, unknown>;
type Words = ShippingMessages["customerAccounts"];

/**
 * Customer accounts (wave 10 unit B, D365): the only writer of `stores.customer_accounts`. `settings:write` changes it; accounts cannot be
 * switched off while a feature that needs them is on (subscriptions, the bonus programme, referrals), a company account buys in the store or a
 * published page is locked (D974), and those features cannot be switched on while accounts are off (`setFeature()`). Audited
 * `store.customer_accounts`.
 */
export async function saveAccountsMode(
  member: Membership,
  mode: unknown,
  words: Words,
  featureLabel: (id: string) => string = (id) => id,
): Promise<{ ok: true } | { ok: false; problems: string[] }> {
  if (!memberCan(member, "settings:write")) return { ok: false, problems: ["Not allowed."] };
  if (!isAccountsMode(mode)) return { ok: false, problems: ["Choose optional, required or off."] };
  const { store } = member;
  if (mode === "off") {
    const problems: string[] = FEATURES_NEEDING_ACCOUNTS.filter((id) => featureOn(store, id)).map((id) => fillWords(words.blockedFeature, { label: featureLabel(id) }));
    const [companies] = await db().execute<Row>(sql`select count(*)::int as n from commerce.customer_companies where store_id = ${store.id}::uuid`);
    const n = Number(companies?.n ?? 0);
    if (n > 0) problems.push(countWords(n, words.blockedCompanies));
    // A published page or article locked with the email key (D974) opens by signing in (`pages.lock_keys`, derived from what is published).
    const locks = await typedRow(
      z.object({ n: col.int }),
      sql`select count(*)::int as n from commerce.pages where store_id = ${store.id}::uuid and lock_keys is not null`,
    );
    const locked = locks?.n ?? 0;
    if (locked > 0) problems.push(countWords(locked, words.blockedLocks));
    if (problems.length > 0) return { ok: false, problems };
  }
  const was = await db().transaction(async (tx) => {
    const [row] = await tx.execute<Row>(sql`select customer_accounts from commerce.stores where id = ${store.id}::uuid for update`);
    await tx.execute(sql`update commerce.stores set customer_accounts = ${mode} where id = ${store.id}::uuid`);
    return (isAccountsMode(row?.customer_accounts) ? row.customer_accounts : "optional") as AccountsMode;
  });
  if (was !== mode) {
    await auditChange(member, "store.customer_accounts", { type: "store", id: store.id, label: store.name }, { customerAccounts: was }, { customerAccounts: mode }, "store");
  }
  updateTag(storeTag(store.slug));
  return { ok: true };
}
