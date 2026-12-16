import type { ReactNode } from "react";

import { PhoneRow } from "@/components/admin/phone-row";
import { fillWords } from "@/lib/admin-fill";
import type { PrivacyMessages } from "@/lib/admin-messages/privacy.en";
import type { ProcessingRecordRow } from "@/lib/personal-purposes";

type Props<R extends ProcessingRecordRow> = {
  rows: readonly R[];
  words: PrivacyMessages;
  /** Who decides each purpose: Kaizena Flow's record says it per row; a store's record says it once, above the rows (D1034). */
  showController: boolean;
  /** How long each purpose's data is kept: the kinds by name on the platform's record, each with its period on a store's. */
  keptFor: (row: R) => ReactNode;
  /** The list's own data attribute, for the page's tests. */
  marker: "processing-record" | "store-record";
};

/**
 * The rows of a record of processing (GDPR Art. 30), Kaizena Flow's (`/admin/platform/processing`) and a store's
 * (`/admin/{store}/privacy/record`, D1034): one card per purpose, with its basis and why, whose data it is, how long it is kept and the
 * tables that hold it, those last a step away. Round 64 (D830): on a phone each purpose is a row of one card, its basis under it, opening
 * the whole entry. A card is not split across printed pages.
 */
export function PurposeRows<R extends ProcessingRecordRow>({ rows, words, showController, keptFor, marker }: Props<R>) {
  const r = words.record;
  const subjectsOf = (row: R) => {
    const people = row.subjects.length > 1 ? row.subjects.filter((s) => s !== "none") : row.subjects;
    return people.map((s) => r.subjectNames[s as keyof typeof r.subjectNames] ?? s).join(", ") || "—";
  };
  return (
    <ol className="flex flex-col gap-4 max-sm:gap-0 max-sm:overflow-hidden max-sm:rounded-panel" {...{ [`data-${marker}`]: "" }}>
      {rows.map((row, index) => (
        <li
          key={row.purpose}
          data-purpose={row.purpose}
          className="rounded-panel border border-line bg-card p-5 break-inside-avoid max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
        >
          <PhoneRow
            last={index === rows.length - 1}
            title={row.what}
            sub={[row.basisText.split(":")[0], showController ? r.controllers[row.controller] : null, row.review ? r.phone.review : null].filter(Boolean).join(" · ")}
            change={r.phone.open}
            done={r.phone.close}
          >
            <h2 className="text-title text-ink max-sm:sr-only">{row.what}</h2>
            {row.review && <p className="mt-1 text-xs font-medium text-warning-text">{r.review}</p>}
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
              <dt className="text-muted">{r.basis}</dt>
              <dd>
                <span className="font-medium">{row.basisText}</span>
                <span className="block text-muted">{row.why}</span>
              </dd>
              {showController && (
                <>
                  <dt className="text-muted">{r.controller}</dt>
                  <dd>{r.controllers[row.controller]}</dd>
                </>
              )}
              <dt className="text-muted">{r.subjects}</dt>
              <dd>{subjectsOf(row)}</dd>
              <dt className="text-muted">{r.retention}</dt>
              <dd>{keptFor(row)}</dd>
              <dt className="text-muted print:hidden">{r.kept}</dt>
              <dd className="print:hidden">
                <details>
                  <summary className="cursor-pointer">{fillWords(r.tables, { n: row.tables.length })}</summary>
                  <p className="mt-1 font-mono text-xs break-words text-muted">{row.tables.join(", ")}</p>
                </details>
              </dd>
            </dl>
          </PhoneRow>
        </li>
      ))}
    </ol>
  );
}
