import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminTextScope } from "@/components/admin/admin-text";
import { DataSkeleton } from "@/components/admin/data/page-parts";
import { hint, tableShell, td, th } from "@/components/admin/data/ui";
import { requireFeature } from "@/components/admin/feature-off";
import { PhoneRow, PhoneRows } from "@/components/admin/phone-row";
import { InventoryHead } from "@/components/admin/inventory/inventory-head";
import { DropShipWaitForm, SupplierFormCard } from "@/components/admin/inventory/suppliers-view";
import { countWords, fillWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { countryName, supplierCountries } from "@/lib/drop-shipping";
import { inventoryPaths } from "@/lib/inventory-admin";
import { areaTexts } from "@/lib/admin-area";
import { INVENTORY_WORDS } from "@/lib/admin-words/inventory";
import { memberCan, requirePermission } from "@/server/permissions";
import { supplierPerformance } from "@/server/supplier-orders";
import { dropShipWait, listDropShipSuppliers } from "@/server/suppliers";

import { saveSupplierAction, saveWaitAction } from "./actions";
import { EmptyState } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Suppliers" };

type Props = PageProps<"/admin/[store]/inventory/suppliers">;

/**
 * Suppliers that ship for the store (drop shipping, D550, `docs/drop-shipping.md` 8): the list, and a short form to add one for staff who may change
 * products. Everyone who can read products sees the list. Read per request.
 */
export default async function SuppliersPage({ params }: Props) {
  const gated = await requirePermission((await params).store, "products:read");
  const shopOff = requireFeature(gated, "shipping");
  if (shopOff) return shopOff;
  const { store } = gated;
  const lang = adminLangOf(gated.account.adminLocale);
  const all = INVENTORY_WORDS[lang];
  const w = all.pages.suppliers;
  return (
    <div className="flex flex-col gap-6">
      <InventoryHead
        slug={store.slug}
        active="suppliers"
        title={w.title}
        intro={<><span className="sm:hidden">{all.phone.suppliersLead}</span><span className="max-sm:hidden">{w.intro}</span></>}
        lang={lang}
      />
      <Suspense fallback={<DataSkeleton />}>
        <Body storeSlug={store.slug} />
      </Suspense>
    </div>
  );
}

async function Body({ storeSlug }: { storeSlug: string }) {
  const member = await requirePermission(storeSlug, "products:read");
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const t = INVENTORY_WORDS[lang];
  const w = t.suppliers;
  const pw = t.phone;
  const write = memberCan(member, "products:write");
  const [suppliers, performance, wait] = await Promise.all([listDropShipSuppliers(store.id), supplierPerformance(store.id), dropShipWait(store.id)]);
  const perf = new Map(performance.map((p) => [p.supplierId, p]));
  const base = inventoryPaths(store.slug).suppliers;
  return (
    <AdminTextScope texts={areaTexts(lang, { inventory: INVENTORY_WORDS })}>
      <div className="flex flex-col gap-6">
        {suppliers.length === 0 ? (
          <EmptyState title={w.none} className="max-w-3xl" />
        ) : (
          <>
          {/* Round 48 (D756): on a phone each supplier is a line: where it ships from, how fast, how many products. */}
          <ul role="list" aria-label={w.caption} className="divide-y divide-line rounded-panel bg-card px-4 sm:hidden">
            {suppliers.map((s) => (
              <li key={s.id} className="flex min-h-14 flex-col justify-center gap-0.5 py-2">
                <Link href={`${base}/${s.id}`} className="text-body text-ink underline underline-offset-2">
                  {s.name}
                </Link>
                <span className="text-caption text-ink-2">
                  {[countryName(s.shipsFrom), countWords(s.dispatchDays, w.days), countWords(s.variants, w.variants)].join(" · ")}
                </span>
              </li>
            ))}
          </ul>
          <div className={`${tableShell} max-sm:hidden`}>
            <table className="w-full text-sm">
              <caption className="sr-only">{w.caption}</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className={th}>{w.name}</th>
                  <th scope="col" className={th}>{w.shipsFrom}</th>
                  <th scope="col" className={th}>{w.dispatch}</th>
                  <th scope="col" className={th}>{w.products}</th>
                  <th scope="col" className={`${th} text-right`}>{w.stock}</th>
                  <th scope="col" className={`${th} text-right`}>{w.onTime}</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0" data-supplier={s.id}>
                    <td className={`${td} font-medium`}>
                      <Link href={`${base}/${s.id}`} aria-label={fillWords(w.open, { name: s.name })} className="underline underline-offset-2">
                        {s.name}
                      </Link>
                      <span className={`${hint} block`}>{s.orderEmail}</span>
                    </td>
                    <td className={td}>
                      {countryName(s.shipsFrom)}
                      {s.outsideEu && <span className={`${hint} block max-w-64`}>{w.outsideEu}</span>}
                    </td>
                    <td className={td}>{countWords(s.dispatchDays, w.days)}</td>
                    <td className={td}>{countWords(s.variants, w.variants)}</td>
                    <td className={`${td} text-right tabular-nums`}>{s.alwaysAvailable ? "∞" : countWords(s.units, w.units)}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {fillWords(w.onTimeOf, { onTime: perf.get(s.id)?.onTime ?? 0, shipped: perf.get(s.id)?.shipped ?? 0 })}
                      {(perf.get(s.id)?.late ?? 0) > 0 && <span className="block text-xs text-danger-text">{w.late}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        {/* On a phone adding a supplier and the wait are rows of one card. */}
        {write && (
          <PhoneRows>
          <PhoneRow flat last={suppliers.length === 0} title={w.addTitle} sub={pw.addSupplierSub} change={pw.open} done={pw.close}>
          <SupplierFormCard
            id={null}
            countries={supplierCountries()}
            defaultCountry={store.details.country ?? store.markets[0]?.code ?? "NO"}
            save={saveSupplierAction.bind(null, store.slug)}
            supplierBase={base}
          />
          </PhoneRow>
          {suppliers.length > 0 && (
            <PhoneRow flat last title={w.waitTitle} sub={fillWords(pw.waitSub, { minutes: wait })} change={pw.change} done={pw.done}>
              <DropShipWaitForm minutes={wait} save={saveWaitAction.bind(null, store.slug)} />
            </PhoneRow>
          )}
          </PhoneRows>
        )}
        <p className={`${hint} max-w-3xl sm:hidden`}>{pw.seller}</p>
        <p className={`${hint} max-w-3xl max-sm:hidden`}>{w.seller}</p>
      </div>
    </AdminTextScope>
  );
}
