"use client";

import { useId } from "react";

import { membersOnly, type LockKey, type RowGate } from "@/lib/content-lock";
import { withLock, withoutLock } from "@/lib/content-lock-edits";
import type { PageRow } from "@/lib/page-content";
import type { PlanChoice } from "@/lib/plan-offer";

import { useAdminText } from "./admin-text";
import { useCountryName } from "./country-name";
import type { PageOwnerContext } from "./page-context";

/**
 * The fields of a page's *Who may read it* card that are not switches: the countries it is for (D338) and its lock (D974). Loaded where they
 * are drawn (`lazy/builder-fields.tsx`), so the builder's first scripts do not carry them.
 */

/**
 * Who reads past the lock line (D974, `docs/locked-content.md`): everyone (no lock), anyone who gives their email, or members with a plan
 * (D979): any of the plans the page's owner sells, or only some, ticked. Choosing a key puts the gate row on the page, under its second row
 * (its starter changes with the key); choosing everyone takes it away. A store whose customer accounts are off is told so, and a page
 * with no plans to sell offers no members. Its words come with the settings panel's (`builderPanel`): `page-editor.tsx` draws it when they do.
 */
export function PageLockField({
  lock,
  gate,
  plans,
  locale,
  newId,
  onRows,
}: {
  lock: NonNullable<PageOwnerContext["lock"]>;
  gate: RowGate | null;
  plans: readonly PlanChoice[] | null;
  locale: string;
  newId: () => string;
  onRows: (edit: (rows: PageRow[]) => PageRow[]) => void;
}) {
  const lw = useAdminText("builderPanel").lock;
  const id = useId();
  const members = gate !== null && membersOnly(gate);
  const off = gate === null && lock.accountsOff;
  const lockWith = (keys: LockKey[], only?: readonly string[]) => onRows((rows) => withLock(rows, keys, newId, locale, only));
  const radio = (checked: boolean, disabled: boolean, onChange: () => void, words: string) => (
    <label className="flex items-center gap-2">
      <input type="radio" name={`${id}-lock`} checked={checked} disabled={!checked && disabled} onChange={onChange} className="accent-brand" />
      {words}
    </label>
  );
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={`${id}-help`} data-page-lock="">
      <legend className="text-sm font-medium">{lw.legend}</legend>
      <div className="flex flex-col gap-2 text-sm">
        {radio(gate === null, false, () => onRows(withoutLock), lw.none)}
        {radio(gate !== null && !members, off, () => lockWith(["email"]), lw.email)}
        {radio(members, off || !plans?.length, () => lockWith(["members"]), lw.members)}
      </div>
      {members && plans && plans.length > 0 && <PlansPicked plans={plans} value={gate.plans} onChange={(only) => lockWith(["members"], only)} />}
      {lock.accountsOff && (
        <p className="text-xs text-muted">
          {lw.accountsOff}{" "}
          {lock.accountsHref && (
            <a href={lock.accountsHref} className="underline">
              {lw.accountsLink}
            </a>
          )}
        </p>
      )}
      <p id={`${id}-help`} className="text-xs text-muted">
        {gate ? lw.line : !plans?.length ? lw.hint : `${lw.hint} ${lw.membersHint}`}
      </p>
    </fieldset>
  );
}

/** The plans that open a members lock (D979): any, as most locks are, or some, ticked; the last one stays until Any plan is chosen. */
function PlansPicked({ plans, value, onChange }: { plans: readonly PlanChoice[]; value: readonly string[] | undefined; onChange: (only: string[] | undefined) => void }) {
  const lw = useAdminText("builderPanel").lock;
  const id = useId();
  const some = value !== undefined && value.length > 0;
  return (
    <div className="flex flex-col gap-2 border-l border-line pl-4 text-sm" data-lock-plans="">
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-plans`} checked={!some} onChange={() => onChange(undefined)} className="accent-brand" />
          {lw.anyPlan}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name={`${id}-plans`} checked={some} onChange={() => onChange([plans[0].id])} className="accent-brand" />
          {lw.somePlans}
        </label>
      </div>
      {some &&
        plans.map((plan) => {
          const on = value.includes(plan.id);
          return (
            <label key={plan.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={on}
                // The last plan stays ticked: a lock no plan opens would open for no one.
                disabled={on && value.length === 1}
                onChange={(event) => onChange(event.target.checked ? [...value, plan.id] : value.filter((planId) => planId !== plan.id))}
                className="accent-brand"
              />
              {plan.name}
            </label>
          );
        })}
    </div>
  );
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
