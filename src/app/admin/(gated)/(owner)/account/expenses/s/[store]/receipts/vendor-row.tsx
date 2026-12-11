import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, hint, label } from "@/components/admin/data/ui";
import { Chip } from "@/components/admin/ui";
import { adminDate, adminDay, type ZoneOf } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { EXPENSES_WORDS } from "@/lib/admin-words/expenses";
import { formatMoney } from "@/lib/money";
import { FETCHES_INVOICES, lastDayOf, projectedMinor, VENDOR_NAMES, type Spend, type Vendor } from "@/lib/vendor-bills";
import type { ConnectionView } from "@/server/vendor-bills";

import { receiptsAction } from "./actions";

type Words = (typeof EXPENSES_WORDS)["en"]["receipts"];

/** What a vendor has charged so far this period, and what it likely comes to by the period's end, in the vendor's own currency. */
export function spendWords(spend: Spend, locale: string, lang: AdminLang, words: { vendorSoFar: string; vendorLikely: string; vendorNone: string }): string {
  if (spend.spentMinor === 0) return words.vendorNone;
  const money = (minor: number) => formatMoney(minor, spend.currency, locale);
  const so = fillWords(words.vendorSoFar, { amount: money(spend.spentMinor) });
  const likely = projectedMinor(spend);
  return likely !== null && likely > spend.spentMinor ? `${so} · ${fillWords(words.vendorLikely, { amount: money(likely), day: adminDay(lastDayOf(spend), "dayMonth", lang) })}` : so;
}

/** The key's form: the key, and for Vercel the team under *Advanced* (only when the key reaches several). */
function KeyForm({ slug, vendor, words, again }: { slug: string; vendor: Vendor; words: Words; again: boolean }) {
  return (
    <ActionForm action={receiptsAction.bind(null, slug, { do: "connect", vendor })} className="flex flex-col gap-3">
      <p className="text-sm text-muted">{words.connectHow[vendor]}</p>
      <label className="flex flex-col gap-1">
        <span className={label}>{words.key}</span>
        <input name="key" type="password" required autoComplete="off" spellCheck={false} className={`${field} font-mono`} />
        <span className={hint}>{words.keyHelp}</span>
      </label>
      {vendor === "vercel" && (
        <details>
          <summary className="cursor-pointer text-sm text-muted">{words.advanced}</summary>
          <label className="mt-2 flex flex-col gap-1">
            <span className={label}>{words.team}</span>
            <input name="team" autoComplete="off" spellCheck={false} className={`${field} font-mono`} />
            <span className={hint}>{words.teamHelp}</span>
          </label>
        </details>
      )}
      <div>
        <SubmitButton>{again ? words.newKey : words.connect}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/**
 * One vendor in *Fetched for you* (D957): not connected, what it brings and *Connect* (its key a step away); connected, when it was last
 * read, the invoices it fetched, its spend so far and a problem it has, with *Fetch now*, a new key and *Disconnect*.
 */
export function VendorRow({
  slug,
  vendor,
  connection,
  store,
  lang,
  locale,
  words,
  overview,
}: {
  slug: string;
  vendor: Vendor;
  connection: ConnectionView | null;
  store: ZoneOf;
  lang: AdminLang;
  locale: string;
  words: Words;
  overview: { vendorSoFar: string; vendorLikely: string; vendorNone: string };
}) {
  const name = VENDOR_NAMES[vendor];
  if (!connection) {
    return (
      <li className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
        <span className="text-body-strong text-ink">{name}</span>
        <span className="text-caption text-muted">{words.vendor[vendor]}</span>
        <details>
          <summary className="w-fit cursor-pointer rounded-md border border-line px-3 py-1.5 text-sm font-medium text-ink">{words.connect}</summary>
          <div className="mt-3">
            <KeyForm slug={slug} vendor={vendor} words={words} again={false} />
          </div>
        </details>
      </li>
    );
  }
  const facts = [
    fillWords(words.keyHint, { hint: connection.hint }),
    connection.syncedAt ? fillWords(words.lastFetched, { when: adminDate(store, connection.syncedAt, "dayTime", lang) }) : words.notYet,
    ...(FETCHES_INVOICES[vendor] ? [countWords(connection.invoicesKept, words.invoicesKept)] : []),
  ];
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body-strong text-ink">{name}</span>
        {connection.problem ? (
          <Chip signal="danger" dot>
            {fillWords(words.problem[connection.problem], { vendor: name })}
          </Chip>
        ) : (
          <Chip signal="positive" dot>
            {words.connected}
          </Chip>
        )}
      </div>
      {connection.spend && <span className="text-body text-ink tabular-nums">{spendWords(connection.spend, locale, lang, overview)}</span>}
      <span className="text-caption text-muted">{facts.join(" · ")}</span>
      <div className="flex flex-wrap items-center gap-2">
        <ActionForm action={receiptsAction.bind(null, slug, { do: "fetch", vendor })}>
          <SubmitButton variant="secondary">{words.fetchNow}</SubmitButton>
        </ActionForm>
        <ActionForm action={receiptsAction.bind(null, slug, { do: "disconnect", vendor })}>
          <SubmitButton variant="secondary">{words.disconnect}</SubmitButton>
        </ActionForm>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-muted">{words.newKey}</summary>
        <div className="mt-3">
          <KeyForm slug={slug} vendor={vendor} words={words} again />
        </div>
      </details>
    </li>
  );
}
