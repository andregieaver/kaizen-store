import { PrintArea } from "@/components/admin/print-area";
import { PrintButton } from "@/components/admin/print-button";
import { AdminLink, PageHeader } from "@/components/admin/ui";
import { fillWords } from "@/lib/admin-fill";
import type { PrivacyMessages } from "@/lib/admin-messages/privacy.en";
import type { Officer } from "@/lib/privacy-officer";
import type { StoreDetails } from "@/server/stores";
import type { StoreRecordRow } from "@/lib/store-processing";

import { PurposeRows } from "./purpose-rows";
import { card, periodText } from "./styles";

type Props = {
  base: string;
  storeName: string;
  details: StoreDetails;
  officer: Officer | null;
  rows: StoreRecordRow[];
  /** The country whose periods apply, as a name in the admin's language; null for the default periods. */
  countryName: string | null;
  /** Kaizena Flow's data processing agreement, on its own site in the admin's language. */
  agreementHref: string;
  words: PrivacyMessages;
};

/**
 * A store's record of processing (D1034): who is responsible, then one row per purpose the store uses with its basis, whose data and how long
 * each kind is kept in the store's country. Printed or saved as PDF from the browser (the page's frame is left out). Homer reads it and prints
 * it; the tables each purpose keeps are one step away for Lisa. Nothing here is a person's data but the officer the store named to be shown.
 */
export function StoreRecordView({ base, storeName, details, officer, rows, countryName, agreementHref, words }: Props) {
  const r = words.record;
  const s = r.store;
  const kinds = words.retention.kinds;
  const company = `${base}/settings/company`;
  const controller = [details.legalName ?? storeName, details.organisationNumber, details.postalAddress, details.contactEmail].filter(Boolean);
  return (
    <PrintArea className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `${base}/privacy`, label: words.common.privacyRequests }}
        title={r.title}
        description={
          <>
            <span className="sm:hidden">{s.lead}</span>
            <span className="max-sm:hidden">{s.description}</span>
          </>
        }
        actions={<PrintButton label={r.print} />}
      />

      <section className={card} data-record-who="">
        <h2 className="text-title text-ink">{s.who}</h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
          <dt className="text-muted">{s.controller}</dt>
          <dd>
            <span className="block font-medium">{controller[0]}</span>
            {controller.slice(1).map((line) => (
              <span key={line} className="block whitespace-pre-line text-muted">
                {line}
              </span>
            ))}
            {!details.legalName && (
              <AdminLink href={company} className="mt-1 inline-block underline print:hidden">
                {s.addDetails}
              </AdminLink>
            )}
          </dd>
          <dt className="text-muted">{s.officer}</dt>
          <dd>
            {officer ? (
              <>
                <span className="block font-medium">{officer.name ?? officer.email}</span>
                {officer.name && <span className="block text-muted">{officer.email}</span>}
                {officer.firm && <span className="block text-muted">{officer.firm}</span>}
              </>
            ) : (
              <span className="text-muted">{s.noOfficer}</span>
            )}{" "}
            <AdminLink href={company} className="underline print:hidden">
              {s.editDetails}
            </AdminLink>
          </dd>
          <dt className="text-muted">{s.processor}</dt>
          <dd>
            <span className="block">{s.processorText}</span>
            <a href={agreementHref} className="underline print:hidden" target="_blank" rel="noopener">
              {s.agreement}
            </a>
          </dd>
        </dl>
        <p className="text-sm text-muted">{countryName ? fillWords(s.periodsIn, { country: countryName }) : s.periodsAny}</p>
      </section>

      <PurposeRows
        rows={rows}
        words={words}
        showController={false}
        marker="store-record"
        keptFor={(row) =>
          row.keptFor.length === 0 ? (
            r.untilPurpose
          ) : (
            <ul className="flex flex-col gap-1">
              {row.keptFor.map((k) => (
                <li key={k.kind}>
                  {kinds[k.kind]}: <span className="font-medium">{periodText(k.period, words.retention.period)}</span>
                </li>
              ))}
            </ul>
          )
        }
      />
    </PrintArea>
  );
}
