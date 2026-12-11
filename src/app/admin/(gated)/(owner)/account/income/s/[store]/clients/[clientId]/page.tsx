import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  ArchiveClientButton,
  DeleteClientButton,
  EditClientButton,
  NewAssignmentButton,
} from "@/components/admin/work/client-actions";
import { ClientAssignments, ClientDetails, ClientFigures } from "@/components/admin/work/client-detail";
import { BillUnbilledTimeSlot, ClientInvoicesSlot } from "@/components/admin/work/invoice-slots";
import { RecurringPanel } from "@/components/admin/work/recurring-panel";
import { Badge } from "@/components/admin/work/work-parts";
import { WorkOff } from "@/components/admin/work/work-off";
import { OFFERABLE_CURRENCIES } from "@/lib/money";
import { listCountries } from "@/server/stores";
import { formDefaults, getClient, listAssignments } from "@/server/work";
import { sellerDetails } from "@/server/work-settings";
import { workBase } from "@/lib/work-paths";
import { memberCan, requirePermission } from "@/server/permissions";
import { PageHeader } from "@/components/admin/ui";
import { workWords } from "@/server/work-words";
import { workText } from "@/lib/work-text";

export const metadata: Metadata = { title: "Client" };

/**
 * One client (D122): who they are and how they are billed, their assignments
 * with what is logged and not yet invoiced, and (later) their invoices. Any
 * member changes a client or archives it; only an owner deletes one, and only
 * one with no history.
 */
export default async function WorkClientPage({ params }: PageProps<"/admin/account/income/s/[store]/clients/[clientId]">) {
  await workWords();
  const tw = workText().pageStoreClientsClientIdPage;
  const { store: slug, clientId } = await params;
  const viewer = await requirePermission(slug, "settings:read");
  const { store } = viewer;
  const off = (await workWords()).w.off;
  if (!store.workOn) return <WorkOff storeSlug={store.slug} title={off.titles.client} words={off} />;
  const client = await getClient(store.id, clientId);
  if (!client) notFound();

  const [assignments, defaults, countries, seller] = await Promise.all([
    listAssignments(store.id, { clientId, status: "all" }),
    formDefaults(store),
    listCountries(),
    sellerDetails(store.id),
  ]);
  const base = workBase(store.slug);
  const locale = store.markets[0]?.locale ?? "en";
  const archived = client.archivedAt !== null;
  const currencies = [...OFFERABLE_CURRENCIES];
  const subtitle = [client.contactName, client.billingEmail].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `${base}/clients`, label: "Clients" }}
        title={client.name}
        status={archived ? <Badge>{tw.archived}</Badge> : undefined}
        meta={[subtitle]}
        actions={
          <>
            <EditClientButton
              storeSlug={store.slug}
              client={client}
              countries={countries.map(({ code, name }) => ({ code, name }))}
              currencies={currencies}
              defaults={defaults}
              sellerCountry={seller.country}
            />
            <ArchiveClientButton storeSlug={store.slug} clientId={client.id} archived={archived} />
          </>
        }
      />

      <ClientFigures client={client} />
      <ClientDetails client={client} locale={locale} paymentDaysDefault={defaults.paymentDays} />

      <section aria-labelledby="assignments-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="assignments-heading" className="text-title text-ink">
            {tw.assignments}
          </h2>
          {archived ? (
            <p className="text-sm text-muted">{tw.bringTheClientBack}</p>
          ) : (
            <NewAssignmentButton
              storeSlug={store.slug}
              clientId={client.id}
              currency={client.currency}
              clientRateMinor={client.defaultHourlyRateMinor}
              locale={locale}
              estimateAlert={defaults.estimateAlert}
            />
          )}
        </div>
        <ClientAssignments base={base} assignments={assignments} locale={locale} />
      </section>

      <BillUnbilledTimeSlot
        storeSlug={store.slug}
        scope={{ clientId: client.id }}
        currency={client.currency}
        locale={locale}
        unbilledMinutes={client.unbilledMinutes}
        unbilledAmountMinor={assignments.reduce((sum, a) => sum + a.summary.unbilledAmountMinor, 0)}
      />
      <ClientInvoicesSlot
        storeSlug={store.slug}
        clientId={client.id}
        clientName={client.name}
        currency={client.currency}
        locale={locale}
        archived={archived}
        unbilledMinutes={client.unbilledMinutes}
      />
      <RecurringPanel
        storeSlug={store.slug}
        clientId={client.id}
        currency={client.currency}
        currencies={currencies}
        locale={locale}
        archived={archived}
      />

      {memberCan(viewer, "owner") && (
        <section aria-labelledby="delete-heading" className="flex flex-col gap-2 border-t border-line pt-4">
          <h2 id="delete-heading" className="text-title text-ink">
            {tw.deleteThisClient}
          </h2>
          <p className="text-sm text-muted">
            {tw.onlyAClientWith}
          </p>
          <DeleteClientButton storeSlug={store.slug} clientId={client.id} name={client.name} />
        </section>
      )}
    </div>
  );
}
