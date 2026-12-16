import type { Metadata } from "next";
import { connection } from "next/server";

import { StoreRecordView } from "@/components/admin/privacy/store-record-view";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { PRIVACY_WORDS } from "@/lib/admin-words/privacy";
import { PLATFORM_LEGAL_SLUGS } from "@/lib/platform-legal-slugs";
import { platformPath } from "@/lib/platform-lang";
import { requirePermission } from "@/server/permissions";
import { storeProcessing } from "@/server/store-processing";

export const metadata: Metadata = { title: "Record of processing" };

/**
 * The store's record of processing (D1034, GDPR Art. 30): the store is the controller of its shoppers' and visitors' data, Kaizena Flow its
 * processor, so the store keeps a record as Kaizena Flow keeps its own (`/admin/platform/processing`). Under Privacy requests, for those who
 * may read customers; it is read, printed or saved as PDF, never edited here.
 */
export default async function StoreProcessingPage({ params }: PageProps<"/admin/[store]/privacy/record">) {
  await connection();
  const member = await requirePermission((await params).store, "customers:read");
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const processing = await storeProcessing(store);
  const countryName = processing.country ? (new Intl.DisplayNames([ADMIN_LANG_FACTS[lang].locale], { type: "region", fallback: "none" }).of(processing.country) ?? processing.country) : null;
  return (
    <StoreRecordView
      base={`/admin/${store.slug}`}
      storeName={store.name}
      details={store.details}
      officer={processing.officer}
      rows={processing.rows}
      countryName={countryName}
      agreementHref={platformPath(lang, `/${PLATFORM_LEGAL_SLUGS.dpa}`)}
      words={PRIVACY_WORDS[lang]}
    />
  );
}
