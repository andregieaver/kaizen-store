import type { Metadata } from "next";

import { connection } from "next/server";

import { AdminTextScope } from "@/components/admin/admin-text";
import { PageHeader } from "@/components/admin/ui/page-header";
import { PrintArea } from "@/components/admin/print-area";
import { PrintButton } from "@/components/admin/print-button";
import { PurposeRows } from "@/components/admin/privacy/purpose-rows";
import { adminLangOf } from "@/lib/admin-lang";
import { PERSONAL_DATA } from "@/lib/personal-data";
import { processingRecord } from "@/lib/personal-purposes";
import { areaTexts } from "@/lib/admin-area";
import { PRIVACY_WORDS } from "@/lib/admin-words/privacy";
import { requirePlatformReader } from "@/server/auth";

export const metadata: Metadata = { title: "Record of processing" };

/**
 * The record of processing (GDPR Art. 30, PSI REG-01): one row per purpose, drawn from the register of personal data by
 * `processingRecord()`, so it never falls behind the code. The purposes, bases and reasons are written in English in
 * `src/lib/personal-purposes.ts` as proposals for the lawyer (`docs/wave-1g-gdpr.md` 3.6); the headings follow the admin's language.
 * Platform admins only; nothing here is a person's data.
 */
export default async function PlatformProcessingPage() {
  await connection();
  const account = await requirePlatformReader();
  const lang = adminLangOf(account.adminLocale);
  const w = PRIVACY_WORDS[lang];
  const r = w.record;
  const rows = processingRecord(PERSONAL_DATA);
  return (
    <AdminTextScope texts={areaTexts(lang, { privacy: PRIVACY_WORDS })}>
      <PrintArea className="flex flex-col gap-6">
        <PageHeader
          title={r.title}
          actions={<PrintButton label={r.print} />}
          description={
            <>
              <span className="sm:hidden">{r.phone.lead}</span>
              <span className="max-sm:hidden">{r.description}</span>
            </>
          }
        />
        <PurposeRows
          rows={rows}
          words={w}
          showController
          marker="processing-record"
          keptFor={(row) =>
            row.retention.length > 0 ? row.retention.map((k) => w.retention.kinds[k as keyof typeof w.retention.kinds] ?? k).join(", ") : r.untilPurpose
          }
        />
      </PrintArea>
    </AdminTextScope>
  );
}
