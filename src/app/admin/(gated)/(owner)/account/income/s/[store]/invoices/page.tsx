import type { Metadata } from "next";

import { InvoicesListView } from "@/components/admin/work/invoices-list";
import { WorkOff } from "@/components/admin/work/work-off";
import { invoiceListFilter, parseInvoiceListParams } from "@/lib/work-invoice-ui";
import { listClients } from "@/server/work";
import { newInvoiceChoices } from "@/server/work-invoice-screens";
import { listWorkInvoices } from "@/server/work-invoices";
import { adminLangOf } from "@/lib/admin-lang";
import { NOTIFICATIONS_WORDS } from "@/lib/admin-words/notifications";
import { memberCan, requirePermission } from "@/server/permissions";
import { getTripletexConnection } from "@/server/tripletex";
import { workWords } from "@/server/work-words";

export const metadata: Metadata = { title: "Invoices" };

const PAGE_SIZE = 25;

/**
 * Work's invoices (docs/work.md 5.2): drafts, issued, overdue, paid and void, filtered by client, issue date and a
 * search, and the place to start a new one. The filters are in the address (`?show=overdue`, which the overview
 * links to).
 */
export default async function WorkInvoicesPage({ params, searchParams }: PageProps<"/admin/account/income/s/[store]/invoices">) {
  await workWords();
  const member = await requirePermission((await params).store, "settings:read");
  const { store } = member;
  const off = (await workWords()).w.off;
  if (!store.workOn) return <WorkOff storeSlug={store.slug} title={off.titles.invoices} words={off} />;
  const search = await searchParams;
  const query = parseInvoiceListParams(search);
  const owner = memberCan(member, "owner");
  const [list, clients, choices, tripletex] = await Promise.all([
    listWorkInvoices(store.id, invoiceListFilter(query, PAGE_SIZE)),
    listClients(store.id, { archived: "all" }),
    newInvoiceChoices(store.id),
    owner ? getTripletexConnection(store.id) : null,
  ]);
  // Bring in from Tripletex (D1044): the owner's, while Tripletex is connected.
  const bringIn =
    tripletex && (tripletex.state === "on" || tripletex.state === "paused")
      ? { href: `/admin/${store.slug}/integrations/tripletex#invoices`, label: NOTIFICATIONS_WORDS[adminLangOf(member.account.adminLocale)].integrations.tripletex.invoicesLink }
      : undefined;
  return (
    <InvoicesListView
      storeSlug={store.slug}
      locale={store.markets[0]?.locale ?? "en"}
      list={list}
      params={query}
      clients={clients.map((client) => ({ id: client.id, name: client.name }))}
      choices={choices}
      openNew={search.new === "1"}
      bringIn={bringIn}
    />
  );
}
