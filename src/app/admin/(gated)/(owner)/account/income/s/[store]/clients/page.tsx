import type { Metadata } from "next";

import { NewClientButton } from "@/components/admin/work/client-actions";
import { ClientsList } from "@/components/admin/work/clients-list";
import { WorkOff } from "@/components/admin/work/work-off";
import { OFFERABLE_CURRENCIES } from "@/lib/money";
import { parseClientListParams } from "@/lib/work-ui";
import { listCountries } from "@/server/stores";
import { formDefaults, listClients } from "@/server/work";
import { sellerDetails } from "@/server/work-settings";
import { workBase } from "@/lib/work-paths";
import { requirePermission } from "@/server/permissions";
import { PageHeader } from "@/components/admin/ui";
import { workWords } from "@/server/work-words";
import { workText } from "@/lib/work-text";

export const metadata: Metadata = { title: "Clients" };

/** Work's clients (D122): who the store bills, with their assignments and what is not yet invoiced. */
export default async function WorkClientsPage({ params, searchParams }: PageProps<"/admin/account/income/s/[store]/clients">) {
  await workWords();
  const tw = workText().pageStoreClientsPage;
  const { store } = await requirePermission((await params).store, "settings:read");
  const off = (await workWords()).w.off;
  if (!store.workOn) return <WorkOff storeSlug={store.slug} title={off.titles.clients} words={off} />;
  const { show, query } = parseClientListParams(await searchParams);
  const [clients, defaults, countries, seller] = await Promise.all([
    listClients(store.id, { archived: show, search: query }),
    formDefaults(store),
    listCountries(),
    sellerDetails(store.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title={tw.clients} description={<>{tw.thePeopleAndCompanies}</>} />
        <NewClientButton
          storeSlug={store.slug}
          countries={countries.map(({ code, name }) => ({ code, name }))}
          currencies={[...OFFERABLE_CURRENCIES]}
          defaults={defaults}
          sellerCountry={seller.country}
        />
      </div>
      <ClientsList base={workBase(store.slug)} clients={clients} query={query} show={show} />
    </div>
  );
}
