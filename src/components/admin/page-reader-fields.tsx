"use client";

import { useEffect, useId, useState, useTransition } from "react";

import { LOCK_FREE_MAX, LOCK_FREE_START, lockKind, type LockKey, type PagePass, type RowGate } from "@/lib/content-lock";
import { withCompany, withFreeReads, withLock, withoutLock } from "@/lib/content-lock-edits";
import { adminDate } from "@/lib/admin-date";
import { minorUnitDigits } from "@/lib/money";
import { GIFT_DAY_CHOICES, GIFT_DEFAULT_DAYS, type PageGiftItem } from "@/lib/page-gifts";
import type { PageRow } from "@/lib/page-content";
import type { PlanChoice } from "@/lib/plan-offer";

import { useAdminLang, useAdminText } from "./admin-text";
import { useCountryName } from "./country-name";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Select, TextInput } from "./ui/field";
import type { LockAction, LockRequest, PageOwnerContext, PassContext } from "./page-context";

/**
 * The fields of a page's *Who may read it* card that are not switches: the countries it is for (D338) and its lock (D974). Loaded where they
 * are drawn (`lazy/builder-fields.tsx`), so the builder's first scripts do not carry them.
 */

/**
 * Who reads past the lock line (D974, `docs/locked-content.md`): everyone (no lock), anyone who gives their email, members with a plan
 * (D979): any of the plans the page's owner sells, or only some, ticked; or, on a store's page while its shop is on, readers who pay for it
 * (D981), at the price typed here (`PassPrice`). Choosing a key puts the gate row on the page, under its second row (its starter changes
 * with the key); choosing everyone takes it away. A store whose customer accounts are off is told so, and a page with no plans to sell offers
 * no members. A store that sells to companies may open a members or paid page to a whole company (D993). Its words come with the settings
 * panel's (`builderPanel`): `page-editor.tsx` draws it when they do.
 */
export function PageLockField({
  lock,
  gate,
  plans,
  title,
  locale,
  newId,
  onRows,
  pageId,
  timeZone,
}: {
  lock: NonNullable<PageOwnerContext["lock"]>;
  gate: RowGate | null;
  plans: readonly PlanChoice[] | null;
  /** The page's title, the pass's name in the cart and on the receipt. */
  title: string;
  locale: string;
  newId: () => string;
  onRows: (edit: (rows: PageRow[]) => PageRow[]) => void;
  /** The page's id once saved: a gift link (D992) opens a saved page. */
  pageId: string | null;
  /** The owner's clock, for until when a gift link works (D812). */
  timeZone: string;
}) {
  const lw = useAdminText("builderPanel").lock;
  const id = useId();
  const kind = gate === null ? null : lockKind(gate);
  const members = kind === "members";
  // Paying is chosen before the page has a price: the lock goes on once its price is saved.
  const [pricing, setPricing] = useState(false);
  const paid = kind === "pass" || pricing;
  const off = gate === null && lock.accountsOff;
  const lockWith = (keys: LockKey[], only?: readonly string[], pass?: string) => {
    setPricing(false);
    onRows((rows) => withLock(rows, keys, newId, locale, only, pass));
  };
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
        {radio(gate === null && !paid, false, () => (setPricing(false), onRows(withoutLock)), lw.none)}
        {radio(kind === "email" && !paid, off, () => lockWith(["email"]), lw.email)}
        {radio(members && !paid, off || !plans?.length, () => lockWith(["members"]), lw.members)}
        {lock.pass && radio(paid, off, () => setPricing(true), lw.pass)}
      </div>
      {members && !paid && plans && plans.length > 0 && <PlansPicked plans={plans} value={gate!.plans} onChange={(only) => lockWith(["members"], only)} />}
      {paid && lock.pass && <PassPrice pass={lock.pass} productId={kind === "pass" ? (gate!.pass ?? null) : null} title={title} locale={locale} onMade={(made) => lockWith(["pass"], undefined, made)} />}
      {/* A whole company (D993): offered while the store sells to companies (its Business feature). */}
      {lock.companies && gate && kind !== "email" && !pricing && (
        <label className="flex items-center gap-2 text-sm" data-company-lock="">
          <input
            type="checkbox"
            checked={gate.company === true}
            onChange={(event) => onRows((rows) => withCompany(rows, event.target.checked))}
            className="accent-brand"
          />
          {members ? lw.companyMembers : lw.companyPass}
        </label>
      )}
      {gate && !pricing && <FreePages free={gate.free ?? null} onChange={(free) => onRows((rows) => withFreeReads(rows, free))} />}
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
      {gate && lock.gifts && <GiftLinks action={lock.gifts} pageId={pageId} timeZone={timeZone} />}
      {/* The lock on the site and what it brought in over the last 30 days (D988), as the Pages list says it. */}
      {lock.result && (
        <p className="text-xs text-ink-2" data-lock-result="">
          {lock.result}
        </p>
      )}
      <p id={`${id}-help`} className="text-xs text-muted">
        {paid ? lw.passHint : gate ? lw.line : !plans?.length ? lw.hint : `${lw.hint} ${lw.membersHint}`}
      </p>
    </fieldset>
  );
}

/**
 * Free pages a month (D990): one box lets readers without the key open a few of the site's locked pages free each month (three, chosen for
 * Homer); ticked, the number is Lisa's. Counted per reader across the site, in a preference cookie, so only readers who allow preference
 * cookies get them.
 */
function FreePages({ free, onChange }: { free: number | null; onChange: (free: number | null) => void }) {
  const lw = useAdminText("builderPanel").lock;
  return (
    <div className="flex flex-col gap-2 text-sm" data-free-pages="">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={free !== null} onChange={(event) => onChange(event.target.checked ? LOCK_FREE_START : null)} className="accent-brand" />
        {lw.free}
      </label>
      {free !== null && (
        <>
          <label className="flex items-center gap-2 pl-6">
            <TextInput
              type="number"
              min={1}
              max={LOCK_FREE_MAX}
              value={free}
              onChange={(event) => onChange(Math.min(LOCK_FREE_MAX, Math.max(1, Math.round(Number(event.target.value) || 1))))}
              className="w-20"
            />
            {lw.freeCount}
          </label>
          <p className="pl-6 text-xs text-muted">{lw.freeHint}</p>
        </>
      )}
    </div>
  );
}

const GIFT_CHOICES = [
  [7, "week"],
  [30, "month"],
  [90, "quarter"],
  [365, "year"],
] as const satisfies readonly (readonly [(typeof GIFT_DAY_CHOICES)[number], string])[];

/**
 * Gift links (D992): Homer presses *Make a gift link* (good for a month) and copies the address, shown this once; how long it works is one
 * choice beside it. The links made are listed with until when each works, how often it was followed, and *Stop*. A page not saved yet says so.
 */
function GiftLinks({ action, pageId, timeZone }: { action: LockAction; pageId: string | null; timeZone: string }) {
  const w = useAdminText("builderPanel").lock.gift;
  const lang = useAdminLang();
  const field = useId();
  const [gifts, setGifts] = useState<PageGiftItem[] | null>(null);
  const [days, setDays] = useState<number>(GIFT_DEFAULT_DAYS);
  const [made, setMade] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, start] = useTransition();
  const when = (iso: string) => adminDate(timeZone, iso, "dayTime", lang);

  useEffect(() => {
    if (!pageId) return;
    let live = true;
    void action({ gifts: pageId }).then((answer) => {
      if (live && answer.ok && "gifts" in answer) setGifts(answer.gifts);
    });
    return () => {
      live = false;
    };
  }, [action, pageId]);

  const step = (request: LockRequest, done: string | null) =>
    start(async () => {
      setCopied(false);
      const answer = await action(request);
      if (!answer.ok) return setMessage({ tone: "error", text: answer.problem });
      if (!("gifts" in answer)) return;
      setGifts(answer.gifts);
      // The address is shown once, when made; a link stopped meanwhile leaves it as it was.
      if ("give" in request) setMade(answer.url);
      setMessage(done ? { tone: "ok", text: done } : null);
    });
  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made);
      setCopied(true);
    } catch {
      // Without the clipboard the address stays selected in its field to copy by hand.
      (document.getElementById(field) as HTMLInputElement | null)?.select();
    }
  };
  const opens = (n: number) => (n === 0 ? w.opensNone : n === 1 ? w.opensOne : w.opensMany.replace("{n}", String(n)));

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3 text-sm" data-gift-links="">
      <p className="font-medium">{w.legend}</p>
      <p className="text-xs text-muted">{w.intro}</p>
      {!pageId ? (
        <p className="text-xs text-muted">{w.saveFirst}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs">{w.days}</span>
              <Select dense value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {GIFT_CHOICES.map(([n, word]) => (
                  <option key={n} value={n}>
                    {w[word]}
                  </option>
                ))}
              </Select>
            </label>
            <Button kind="main" size="dense" onClick={() => step({ give: { page: pageId, days } }, w.made)} disabled={busy} data-make-gift="">
              {w.make}
            </Button>
          </div>
          {made && (
            <div className="flex flex-col gap-1">
              <label htmlFor={field} className="text-xs font-medium">
                {w.address}
              </label>
              <div className="flex gap-2">
                <input id={field} readOnly value={made} onFocus={(event) => event.target.select()} className="min-h-9 min-w-0 flex-1 rounded-md border border-line bg-card px-2 font-mono text-xs" data-made-gift="" />
                <Button size="dense" onClick={() => void copy()}>
                  {copied ? w.copied : w.copy}
                </Button>
              </div>
            </div>
          )}
          <div role="status" aria-live="polite" className="text-xs">
            {message && <p className={message.tone === "error" ? "text-danger-text" : ""}>{message.text}</p>}
          </div>
          {gifts && gifts.length === 0 ? (
            <EmptyState compact title={w.none} />
          ) : (
            <ul aria-label={w.list} className="flex flex-col divide-y divide-line">
              {gifts?.map((gift) => (
                <li key={gift.id} className="flex items-center gap-2 py-1.5" data-gift-row="">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-xs text-ink">
                      {gift.revokedAt ? w.stoppedOn.replace("{when}", when(gift.revokedAt)) : (gift.live ? w.open : w.ended).replace("{when}", when(gift.expiresAt))}
                    </span>
                    <span className="text-xs text-muted">{opens(gift.opens)}</span>
                  </div>
                  {gift.live && (
                    <Button kind="quiet" size="dense" onClick={() => step({ stop: { page: pageId, gift: gift.id } }, w.stopped)} disabled={busy}>
                      {w.stop}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** An amount typed in a currency's units (`49`, `49,50`) in minor units, or null when it is empty or not an amount. */
function minorOf(typed: string, currency: string): number | null {
  const text = typed.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  return Math.round(Number(text) * 10 ** minorUnitDigits(currency));
}

/** Minor units as the field shows them: `49`, or `49.50` where there are cents. */
function typedOf(minor: number, currency: string): string {
  const digits = minorUnitDigits(currency);
  return minor % 10 ** digits === 0 ? String(minor / 10 ** digits) : (minor / 10 ** digits).toFixed(digits);
}

/** What a page costs until its owner types a price: 49 in a krone currency, else 5. */
const startingPrice = (currency: string) => (["NOK", "SEK", "DKK", "ISK"].includes(currency) ? "49" : "5");

/**
 * A paid page's price (D981): Homer types one price in the store's main country and presses *Lock with this price* (later *Save the price*),
 * which makes or changes the page's pass and puts the lock on. Customise holds Lisa's: how long it stays open, and a price of its own in
 * each other country (empty follows the store's price rule there, else the main price where the currency is the same, else it is not sold
 * there). A price is live once saved, on the published page too.
 */
function PassPrice({ pass, productId, title, locale, onMade }: { pass: PassContext; productId: string | null; title: string; locale: string; onMade: (productId: string) => void }) {
  const lw = useAdminText("builderPanel").lock;
  const name = useCountryName();
  const id = useId();
  const [main, ...others] = pass.markets;
  const [read, setRead] = useState<{ pass: PagePass | null; ruled: string[]; canPrice: boolean } | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [days, setDays] = useState<number | null>(null);
  const [state, setState] = useState<{ busy: boolean; saved: boolean; problem: string | null }>({ busy: false, saved: false, problem: null });
  useEffect(() => {
    let live = true;
    void pass.action({ read: productId }).then((answer) => {
      if (!live) return;
      if (!answer.ok) return setState({ busy: false, saved: false, problem: answer.problem });
      if (!("pass" in answer)) return;
      setRead(answer);
      setDays(answer.pass?.days ?? null);
      const own = answer.pass ? Object.entries(answer.pass.prices).filter(([, price]) => !price.derived) : [];
      const currency = (code: string) => pass.markets.find((m) => m.code === code)?.currency ?? main.currency;
      setTyped({ [main.code]: startingPrice(main.currency), ...Object.fromEntries(own.map(([code, price]) => [code, typedOf(price.minor, currency(code))])) });
    });
    return () => {
      live = false;
    };
  }, [pass, productId, main]);
  if (!read) return state.problem ? <p className="text-xs text-danger">{state.problem}</p> : null;
  const save = async () => {
    setState({ busy: true, saved: false, problem: null });
    const prices = Object.fromEntries(pass.markets.map((m) => [m.code, typed[m.code] ? minorOf(typed[m.code], m.currency) : null]));
    const answer = await pass.action({ save: { productId, title, locale, prices, days } });
    if (!answer.ok) return setState({ busy: false, saved: false, problem: answer.problem });
    if (!("pass" in answer)) return;
    setRead(answer);
    setState({ busy: false, saved: true, problem: null });
    if (!productId && answer.pass) onMade(answer.pass.productId);
  };
  const field = (code: string, currency: string, label: string, placeholder?: string) => (
    <label key={code} className="flex flex-col gap-1">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <TextInput
          inputMode="decimal"
          value={typed[code] ?? ""}
          placeholder={placeholder}
          disabled={!read.canPrice}
          onChange={(event) => (setTyped({ ...typed, [code]: event.target.value }), setState({ busy: false, saved: false, problem: null }))}
          className="w-28"
        />
        <span className="text-muted">{currency}</span>
      </span>
    </label>
  );
  return (
    <div className="flex flex-col gap-3 border-l border-line pl-4 text-sm" data-lock-pass="">
      {field(main.code, main.currency, lw.price.replace("{country}", name(main.code)))}
      {read.canPrice ? (
        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={state.busy} className="button-primary min-h-10 rounded-button px-4 font-medium disabled:opacity-60">
            {state.busy ? lw.saving : productId ? lw.savePrice : lw.usePrice}
          </button>
          {state.saved && <span role="status" className="text-xs text-muted">{lw.saved}</span>}
        </div>
      ) : (
        <p className="text-xs text-muted">{lw.noPrice}</p>
      )}
      {state.problem && <p role="alert" className="text-xs text-danger">{state.problem}</p>}
      <details className="flex flex-col gap-2">
        <summary className="cursor-pointer text-xs font-medium">{lw.customise}</summary>
        <fieldset className="mt-2 flex flex-col gap-2">
          <legend className="text-xs font-medium">{lw.stays}</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name={`${id}-days`} checked={days === null} onChange={() => setDays(null)} className="accent-brand" />
            {lw.forGood}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name={`${id}-days`} checked={days !== null} onChange={() => setDays(30)} className="accent-brand" />
            {lw.forDays}
          </label>
          {days !== null && (
            <label className="flex items-center gap-2 pl-6">
              <TextInput type="number" min={1} max={3650} value={days} onChange={(event) => setDays(Math.max(1, Math.round(Number(event.target.value) || 1)))} className="w-24" />
              {lw.days}
            </label>
          )}
        </fieldset>
        {others.length > 0 && (
          <fieldset className="mt-2 flex flex-col gap-2">
            <legend className="text-xs font-medium">{lw.otherPrices}</legend>
            {others.map((m) =>
              field(m.code, m.currency, name(m.code), read.ruled.includes(m.code) ? lw.byRule : m.currency === main.currency ? lw.sameAs.replace("{country}", name(main.code)) : lw.notSold),
            )}
          </fieldset>
        )}
      </details>
    </div>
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
