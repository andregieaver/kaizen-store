import type { FinderGroup } from "./finder-groups";
import { RECORDS_PER_KIND } from "./finder-records";

/**
 * Records in the platform's page finder (code review 2.1, ecosystem plan E2.2's "left: the platform's own records"): after the pages, ⌘K
 * offers the stores and the customers (the people who run stores) that match, at most five of each, as the Stores and Customers lists find
 * them (a store by its name, address, owner or domain; a person by their name, email or a store of theirs), each a link to its own page.
 * Pure: the rows. The reads are the lists' own (`storeBillingPage()`, `platformCustomerPage()`).
 */

export type PlatformFoundStore = { slug: string; name: string; storeStatus: string; planName: string | null };
export type PlatformFoundAccount = { id: string; name: string; email: string; stores: readonly { name: string }[] };

/** The finder's rows: a store by name with its address and plan, a person by name (else email) with their email and stores. */
export function platformRecordGroups(
  { stores, accounts }: { stores: readonly PlatformFoundStore[]; accounts: readonly PlatformFoundAccount[] },
  { closed, noPlan }: { closed: string; noPlan: string },
  per = RECORDS_PER_KIND,
): FinderGroup[] {
  const groups: FinderGroup[] = [
    {
      kind: "store",
      items: stores.slice(0, per).map((store) => ({
        title: store.name || store.slug,
        group: store.storeStatus === "closed" ? closed : "",
        what: [`/${store.slug}`, store.planName ?? noPlan].join(" · "),
        href: `/admin/platform/stores/${encodeURIComponent(store.slug)}`,
      })),
    },
    {
      kind: "account",
      items: accounts.slice(0, per).map((account) => ({
        title: account.name || account.email,
        group: "",
        what: [account.name ? account.email : null, account.stores.map((store) => store.name).join(", ") || null].filter(Boolean).join(" · "),
        href: `/admin/platform/customers/${encodeURIComponent(account.id)}`,
      })),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}
