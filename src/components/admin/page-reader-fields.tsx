"use client";

import { useId, useMemo } from "react";

import { ADMIN_LANG_FACTS } from "@/lib/admin-lang";
import { regionName } from "@/lib/markets";

import { useAdminLang, useAdminText } from "./admin-text";
import type { PageOwnerContext } from "./page-context";

/** The fields of a page's *Who may read it* card that are not switches: the countries it is for (D338) and its lock (D974). */

/**
 * Who reads past the lock line (D974, `docs/locked-content.md`): everyone (no lock), or anyone who gives their email. Choosing the email puts
 * the gate row on the page, under its second row; choosing everyone takes it away. A store whose customer accounts are off is told so.
 */
export function PageLockField({
  lock,
  locked,
  onLock,
  onUnlock,
}: {
  lock: NonNullable<PageOwnerContext["lock"]>;
  locked: boolean;
  onLock: () => void;
  onUnlock: () => void;
}) {
  const ew = useAdminText("builder").editor;
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={`${id}-help`} data-page-lock="">
      <legend className="text-sm font-medium">{ew.lockLegend}</legend>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-lock`} checked={!locked} onChange={onUnlock} className="accent-brand" />
          {ew.lockNone}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-lock`} checked={locked} disabled={!locked && lock.accountsOff} onChange={onLock} className="accent-brand" />
          {ew.lockEmail}
        </label>
      </div>
      {lock.accountsOff && (
        <p className="text-xs text-muted">
          {ew.lockAccountsOff}{" "}
          {lock.accountsHref && (
            <a href={lock.accountsHref} className="underline">
              {ew.lockAccountsLink}
            </a>
          )}
        </p>
      )}
      <p id={`${id}-help`} className="text-xs text-muted">
        {locked ? ew.lockLine : ew.lockHint}
      </p>
    </fieldset>
  );
}

/** A country's name in the admin's language (D338). */
export function useCountryName(): (code: string) => string {
  const locale = ADMIN_LANG_FACTS[useAdminLang()].locale;
  return useMemo(() => (code: string) => regionName(code, locale), [locale]);
}

/**
 * The countries a store's page or article is for (D338): every country, as most pages are, or some, ticked. Homer leaves it; Lisa ticks.
 * Ticking none is not a choice (the page would be nowhere): the last one stays until another is ticked or Every country is chosen.
 */
export function CountriesField({ countries, value, onChange }: { countries: readonly string[]; value: string[] | undefined; onChange: (markets: string[] | undefined) => void }) {
  const ew = useAdminText("builder").editor;
  const name = useCountryName();
  const id = useId();
  const some = value !== undefined && value.length > 0;
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={`${id}-help`}>
      <legend className="text-sm font-medium">{ew.countries}</legend>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-scope`} checked={!some} onChange={() => onChange(undefined)} className="accent-brand" />
          {ew.everyCountry}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-scope`} checked={some} onChange={() => onChange([countries[0]])} className="accent-brand" />
          {ew.someCountries}
        </label>
      </div>
      {some && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" data-page-countries="">
          {countries.map((code) => {
            const on = value.includes(code);
            return (
              <label key={code} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={on}
                  // The last country stays ticked: a page for no country would be nowhere.
                  disabled={on && value.length === 1}
                  onChange={(event) => onChange(event.target.checked ? [...value, code].sort() : value.filter((c) => c !== code))}
                  className="accent-brand"
                />
                {name(code)}
              </label>
            );
          })}
        </div>
      )}
      <p id={`${id}-help`} className="text-xs text-muted">
        {ew.countriesHint}
      </p>
    </fieldset>
  );
}
