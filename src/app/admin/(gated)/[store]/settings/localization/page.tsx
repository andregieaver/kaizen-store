import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { FoldRow } from "@/components/admin/fold-row";
import { ROUND_STEPS } from "@/lib/currency";
import { currencyName, languageName, languageOptions } from "@/lib/localization";
import { fullCatalog, isBuiltIn } from "@/lib/ui-catalog-all";
import { OFFERABLE_CURRENCIES, minorUnitDigits } from "@/lib/money";
import { featureOn } from "@/lib/store-features";
import { isInternational } from "@/lib/markets";
import type { FrontDoor } from "@/lib/store-address";
import { memberCan, requirePermission } from "@/server/permissions";
import { enabledLanguages } from "@/server/languages";
import { uiCounts } from "@/server/ui-text";
import { PageHeader } from "@/components/admin/ui";
import type { SettingsMessages } from "@/lib/admin-messages/settings.en";
import { listCountries, type Store } from "@/server/stores";

import { LANGUAGE_RULES, OWN_CURRENCY, regionCurrency } from "@/lib/language-rule";
import { SETTINGS_WORDS } from "@/lib/admin-words/settings";

import { saveFrontDoorAction } from "../countries/actions";
import { switchOnFromPageAction } from "../features/actions";
import { fetchRatesAction, saveCurrenciesAction, saveLanguagesAction, saveStoreLanguageAction, saveVisitorLanguageAction } from "./actions";

export const metadata: Metadata = { title: "Languages and currencies" };

const input = "min-h-10 rounded-md border border-line bg-card px-3 text-sm";

export default async function LocalizationPage({ params }: PageProps<"/admin/[store]/settings/localization">) {
  const current = await requirePermission((await params).store, "settings:read");
  const { store } = current;
  const owner = memberCan(current, "owner");
  const lang = adminLangOf(current.account.adminLocale);
  const w = SETTINGS_WORDS[lang].localization;
  const { localization, markets } = store;
  // Several languages and Several currencies (D178): each section is there while its feature is on; what was chosen is kept while off.
  const languagesOn = featureOn(store, "languages");
  const currenciesOn = featureOn(store, "currencies");
  const [languages, counts] = await Promise.all([enabledLanguages(), uiCounts()]);
  const catalogSize = fullCatalog().length;
  /** Where a language's interface text (buttons, cart, checkout, emails) stands. */
  const interfaceOf = (code: string) => {
    if (isBuiltIn(code)) return w.byHand;
    const c = counts[code];
    if (!c || c.translated === 0) return w.untranslated;
    const share = Math.min(100, Math.round((c.translated / catalogSize) * 100));
    return `${fillWords(w.translated, { share })}${c.reviewed >= c.translated ? w.reviewed : w.notReviewed}`;
  };
  const main = localization.locales[0];
  // Every variant of every language the platform offers (D111), for the one-language choice while Several languages is off.
  const allLocales = languageOptions(languages).flatMap(({ locales }) => locales);
  // Every country the store keeps, offered or not, keeps its language and currency.
  const ownLanguages = new Set(store.keptMarkets.map((market) => market.ownLocale.split("-")[0]));
  const natives = new Set(store.keptMarkets.map((market) => market.nativeCurrency));
  const offered = new Set(localization.currencies.map((c) => c.currency));
  const currencyOf = new Map(localization.currencies.map((c) => [c.currency, c]));
  // The countries' own first, then the offered ones, then the rest.
  const currencies = [...OFFERABLE_CURRENCIES].sort((a, b) => {
    const rank = (c: string) => (natives.has(c) ? 0 : offered.has(c) ? 1 : 2);
    return rank(a) - rank(b) || a.localeCompare(b);
  });
  // What the address of a store in several countries opens (D918, D926), read as the Countries page reads it: the language rule decides
  // its front page only while it opens the main country, so the visitor's language says which, with the button to open that country.
  const sellsInternational = markets.some((m) => isInternational(m.code));
  const home = markets[0];
  const doorNow: FrontDoor | null =
    featureOn(store, "countries") && home && markets.length > 1
      ? store.frontDoor === "international" && !sellsInternational ? "chooser" : store.frontDoor
      : null;
  const door =
    doorNow && home
      ? { now: doorNow, country: (await listCountries()).find((c) => c.code === home.code)?.name ?? home.code, editor: memberCan(current, "settings:write") }
      : null;

  return (
    <div className="flex flex-col gap-10">
      {/* Round 23 (D688): what shoppers get in one line; how it all works is folded at the end. */}
      <PageHeader title={w.title} description={fillWords(w.lead, { language: languageName(main), currencies: [...new Set(markets.map((m) => m.currency))].join(", ") })} />

      <section className="flex flex-col gap-4" aria-labelledby="languages">
        <h2 id="languages" className="text-title text-ink">{w.languages}</h2>
        {languagesOn && <p className="text-sm text-muted">{w.languagesText}</p>}
        {!languagesOn ? (
          <ul className="divide-y divide-line rounded-lg border border-line bg-card px-5">
            <FoldRow
              title={w.languageRow}
              sub={[languageName(main), ...markets.filter((m) => m.ownLocale !== main).map((m) => `${m.name}: ${languageName(m.ownLocale)}`)].join(" · ")}
              action={owner ? w.change : null}
            >
            <ActionForm action={saveStoreLanguageAction.bind(null, store.slug)} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="main-language" className="text-sm font-medium">{w.mainLanguage}</label>
                <select id="main-language" name="main" defaultValue={main} disabled={!owner} className={input}>
                  {allLocales.map((locale) => (
                    <option key={locale} value={locale}>{languageName(locale)} ({locale})</option>
                  ))}
                </select>
              </div>
              <h3 className="text-body-strong text-ink">{w.countryLanguage}</h3>
              <p className="text-sm text-muted">
                <Example text={w.countryLanguageOne} code="/no" />
              </p>
              <ul className="flex flex-col gap-2">
                {markets.map((market) => (
                  <li key={market.code} className="flex items-center justify-between gap-3">
                    <label htmlFor={`market-${market.code}`}>{market.name}</label>
                    <select id={`market-${market.code}`} name={`market:${market.code}`} defaultValue={market.ownLocale} disabled={!owner} className={input}>
                      {allLocales.map((locale) => (
                        <option key={locale} value={locale}>{languageName(locale)} ({locale})</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
              {owner && <div><SubmitButton>{w.saveLanguage}</SubmitButton></div>}
            </ActionForm>
            </FoldRow>
            <OfferMoreRow slug={store.slug} feature="languages" owner={owner} title={w.moreLanguagesRow} sub={w.moreLanguagesSub} words={w} />
          </ul>
        ) : (
        <ActionForm action={saveLanguagesAction.bind(null, store.slug)} className="flex flex-col gap-4">
          <table className="w-full rounded-panel border border-line bg-card text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="px-4 py-2 font-medium">{w.language}</th>
                <th scope="col" className="px-4 py-2 font-medium">{w.offer}</th>
                <th scope="col" className="px-4 py-2 font-medium">{w.main}</th>
              </tr>
            </thead>
            <tbody>
              {languageOptions(languages).map(({ lang: code, locales }) => {
                const current = localization.locales.find((locale) => locale.split("-")[0] === code);
                const required = ownLanguages.has(code);
                return (
                  <tr key={code} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-2 font-normal">
                      {languageName(current ?? locales[0])}
                      {locales.length > 1 && (
                        <select
                          name={`variant:${code}`}
                          defaultValue={current ?? locales[0]}
                          aria-label={fillWords(w.variantOf, { language: languageName(locales[0]) })}
                          disabled={!owner}
                          className={`${input} ml-3 min-h-8 py-0`}
                        >
                          {locales.map((locale) => (
                            <option key={locale} value={locale}>{locale}</option>
                          ))}
                        </select>
                      )}
                      <span className="block text-xs text-muted">{interfaceOf(code)}</span>
                    </th>
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        name={`language:${code}`}
                        defaultChecked={current !== undefined}
                        disabled={!owner || required}
                        aria-label={fillWords(w.offerLanguage, { language: languageName(locales[0]) })}
                      />
                      {required && <input type="hidden" name={`language:${code}`} value="on" />}
                      {required && <span className="ml-2 text-xs text-muted">{w.countrysLanguage}</span>}
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="radio"
                        name="main"
                        value={code}
                        defaultChecked={main?.split("-")[0] === code}
                        disabled={!owner}
                        aria-label={fillWords(w.isMain, { language: languageName(locales[0]) })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h3 className="text-body-strong text-ink">{w.countryLanguage}</h3>
          <p className="text-sm text-muted">
            <Example text={w.countryLanguageSeveral} code="/no" />
          </p>
          <ul className="flex flex-col gap-2">
            {markets.map((market) => (
              <li key={market.code} className="flex items-center justify-between gap-3">
                <label htmlFor={`market-${market.code}`}>{market.name}</label>
                <select
                  id={`market-${market.code}`}
                  name={`market:${market.code}`}
                  defaultValue={market.ownLocale.split("-")[0]}
                  disabled={!owner}
                  className={input}
                >
                  {localization.locales.map((locale) => (
                    <option key={locale} value={locale.split("-")[0]}>{languageName(locale)}</option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {owner && <div><SubmitButton>{w.saveLanguages}</SubmitButton></div>}
        </ActionForm>
        )}
      </section>

      {languagesOn && localization.locales.length > 1 && (
        <VisitorLanguage
          slug={store.slug}
          owner={owner}
          words={w}
          locales={localization.locales}
          settings={store.languageSettings}
          currencies={currenciesOn ? localization.currencies.map((c) => c.currency) : null}
          adminLocale={ADMIN_LANG_FACTS[lang].locale}
          door={door}
          toMain={SETTINGS_WORDS[lang].countries.door.toMain}
        />
      )}

      <section className="flex flex-col gap-4" aria-labelledby="currencies">
        <h2 id="currencies" className="text-title text-ink">{w.currencies}</h2>
        {currenciesOn && <p className="text-sm text-muted">{w.currenciesText}</p>}
        {!currenciesOn ? (
          <ul className="divide-y divide-line rounded-lg border border-line bg-card px-5">
            <li className="flex min-h-14 items-center justify-between gap-3 py-3">
              <span className="flex min-w-0 flex-col">
                <span className="text-body text-ink">{w.countryCurrencyRow}</span>
                <span className="text-caption text-ink-2">{markets.map((m) => `${m.name}: ${m.currency}`).join(" · ")}</span>
              </span>
              <a href={`/admin/${store.slug}/settings/countries`} className="shrink-0 text-sm font-medium text-ink underline underline-offset-2">{w.countriesLink}</a>
            </li>
            <OfferMoreRow slug={store.slug} feature="currencies" owner={owner} title={w.moreCurrenciesRow} sub={w.moreCurrenciesSub} words={w} />
          </ul>
        ) : (
        <>
        <ActionForm action={saveCurrenciesAction.bind(null, store.slug)} className="flex flex-col gap-4">
          <table className="w-full rounded-panel border border-line bg-card text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="px-4 py-2 font-medium">{w.currency}</th>
                <th scope="col" className="px-4 py-2 font-medium">{w.offer}</th>
                <th scope="col" className="px-4 py-2 font-medium">{w.rate}</th>
                <th scope="col" className="px-4 py-2 font-medium">{w.roundTo}</th>
              </tr>
            </thead>
            <tbody>
              {currencies.map((currency) => {
                const set = currencyOf.get(currency);
                const native = natives.has(currency);
                const digits = minorUnitDigits(currency);
                const step = set ? set.roundTo / 10 ** digits : 0;
                const steps = ROUND_STEPS.includes(step as (typeof ROUND_STEPS)[number]) || step === 1 / 10 ** digits ? ROUND_STEPS : [...ROUND_STEPS, step].sort((a, b) => a - b);
                return (
                  <tr key={currency} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-2 font-normal">
                      {currencyName(currency, ADMIN_LANG_FACTS[lang].locale)}
                      {native && <span className="ml-2 text-xs text-muted">{w.countrysCurrency}</span>}
                    </th>
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        name={`offer:${currency}`}
                        defaultChecked={native || offered.has(currency)}
                        disabled={!owner || native}
                        aria-label={fillWords(w.offerCurrency, { currency })}
                      />
                    </td>
                    <td className="px-4 py-2">
                      {currency === "EUR" ? (
                        <span className="text-muted">1</span>
                      ) : (
                        <input
                          name={`rate:${currency}`}
                          inputMode="decimal"
                          defaultValue={set?.rate ?? ""}
                          placeholder={w.notSet}
                          disabled={!owner}
                          aria-label={fillWords(w.rateOf, { currency })}
                          className={`${input} w-32`}
                        />
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <select name={`round:${currency}`} defaultValue={String(step)} disabled={!owner} aria-label={fillWords(w.roundCurrency, { currency })} className={input}>
                        {steps.map((s) => (
                          <option key={s} value={s}>{s === 0 ? w.noRounding : s.toLocaleString(ADMIN_LANG_FACTS[lang].locale)}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="ratesAuto" defaultChecked={store.ratesAuto} disabled={!owner} />
            {w.auto}
          </label>
          {store.ratesUpdatedAt && (
            <p className="text-xs text-muted">{fillWords(w.updated, { when: new Date(store.ratesUpdatedAt).toLocaleString(ADMIN_LANG_FACTS[lang].locale) })}</p>
          )}
          {owner && <div><SubmitButton>{w.saveCurrencies}</SubmitButton></div>}
        </ActionForm>
        {owner && (
          <ActionForm action={fetchRatesAction.bind(null, store.slug)}>
            <SubmitButton>{w.fetch}</SubmitButton>
          </ActionForm>
        )}
        </>
        )}
      </section>

      <details className="rounded-lg border border-line bg-card px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 text-body text-ink [&::-webkit-details-marker]:hidden">
          {w.howTitle}
          <span className="text-sm font-medium underline underline-offset-2">{w.read}</span>
        </summary>
        <div className="flex flex-col gap-3 pb-5 text-body text-ink-2">
          <p><Example text={w.description} code="/no-en-eur" /></p>
          <p>{w.languagesText}</p>
          <p>{w.currenciesText}</p>
        </div>
      </details>
    </div>
  );
}

/** A feature that is off, offered where it is missed (round 23): the owner switches it on here; anyone else is told who can. */
function OfferMoreRow({ slug, feature, owner, title, sub, words: w }: { slug: string; feature: "languages" | "currencies"; owner: boolean; title: string; sub: string; words: LocalizationWords }) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 py-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body text-ink">{title}</span>
        <span className="text-caption text-ink-2">{owner ? sub : w.ownerSwitches}</span>
      </span>
      {owner && (
        <ActionForm action={switchOnFromPageAction.bind(null, slug, feature)} className="shrink-0">
          <SubmitButton variant="secondary">{w.offerMore}</SubmitButton>
        </ActionForm>
      )}
    </li>
  );
}


type LocalizationWords = SettingsMessages["localization"];

/**
 * The language a visitor is first shown (D479): the store's rule, plainly worded, then whether the currency goes with the language and
 * which currency each language takes. Only while Several languages is on and the store has more than one; the currency part only while
 * Several currencies is on too. For a store in several countries it first says what its address opens (D918), since the rule decides that
 * front page only while the address opens the main country, with the button to open it and the way to the other choices under Countries.
 */
function VisitorLanguage({
  slug,
  owner,
  words: w,
  locales,
  settings,
  currencies,
  adminLocale,
  door,
  toMain,
}: {
  slug: string;
  owner: boolean;
  words: LocalizationWords;
  locales: string[];
  settings: Store["languageSettings"];
  /** The currencies offered; null with Several currencies off. */
  currencies: string[] | null;
  adminLocale: string;
  /** What the address of a store in several countries opens, its main country's name, and whether this person may change it; else null. */
  door: { now: FrontDoor; country: string; editor: boolean } | null;
  /** "Open {country} instead", the Countries page's button. */
  toMain: string;
}) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="visitor-language">
      <h2 id="visitor-language" className="text-title text-ink">{w.visitorTitle}</h2>
      <p className="text-sm text-muted">{w.visitorText}</p>
      {door && (
        <div role="note" aria-label={w.doorLabel} className="flex flex-col items-start gap-3 rounded-md border border-line bg-sunken px-4 py-3">
          <p className="text-sm text-ink">
            {door.now === "main" ? fillWords(w.doorMain, { country: door.country }) : door.now === "international" ? w.doorInternational : w.doorChooser}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {door.now !== "main" && door.editor && (
              <ActionForm action={saveFrontDoorAction.bind(null, slug, "main")}>
                <SubmitButton variant="secondary">{fillWords(toMain, { country: door.country })}</SubmitButton>
              </ActionForm>
            )}
            <Link href={`/admin/${slug}/settings/countries`} className="text-sm underline underline-offset-2">{w.doorMore}</Link>
          </div>
        </div>
      )}
      <ActionForm action={saveVisitorLanguageAction.bind(null, slug)} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{w.visitorTitle}</legend>
          {LANGUAGE_RULES.map((rule) => (
            <label key={rule} className="flex items-start gap-3 rounded-md border border-line bg-card px-4 py-3 has-[:checked]:border-ink">
              <input type="radio" name="rule" value={rule} defaultChecked={settings.rule === rule} disabled={!owner} className="mt-1" />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-ink">{w.rules[rule].label}</span>
                <span className="text-xs text-muted">{w.rules[rule].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {/* One country: the rule decides its front page. Several: the note above says what the address opens; links keep their language. */}
        <p className="text-xs text-muted">{door ? w.languageLinks : w.frontDoor}</p>

        <h3 className="text-body-strong text-ink">{w.followTitle}</h3>
        {currencies && currencies.length > 1 ? (
          <>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="currencyFollows" defaultChecked={settings.currencyFollows} disabled={!owner} className="mt-1" />
              <span className="flex flex-col gap-0.5">
                {w.follow}
                <span className="text-xs text-muted">{w.followHint}</span>
              </span>
            </label>
            {/* Homer ticks the box and gets each variant's own currency; Lisa opens the list to choose another. */}
            <details className="rounded-md border border-line bg-card px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">{w.eachCurrency}</summary>
            <ul className="mt-3 flex flex-col gap-2">
              {locales.map((locale) => {
                const code = locale.split("-")[0];
                const variant = regionCurrency(locale);
                const fallback = variant && currencies.includes(variant) ? variant : null;
                return (
                  <li key={locale} className="flex items-center justify-between gap-3">
                    <label htmlFor={`currency-${code}`}>{languageName(locale)}</label>
                    <select
                      id={`currency-${code}`}
                      name={`currency:${code}`}
                      defaultValue={settings.currencies[code] ?? ""}
                      disabled={!owner}
                      aria-label={fillWords(w.languageCurrency, { language: languageName(locale) })}
                      className={input}
                    >
                      <option value="">{fallback ? currencyName(fallback, adminLocale) : w.countrysOwn}</option>
                      {fallback && <option value={OWN_CURRENCY}>{w.countrysOwn}</option>}
                      {currencies
                        .filter((currency) => currency !== fallback)
                        .map((currency) => (
                          <option key={currency} value={currency}>{currencyName(currency, adminLocale)}</option>
                        ))}
                    </select>
                  </li>
                );
              })}
            </ul>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted">{w.followOff}</p>
        )}
        {owner && <div><SubmitButton>{w.saveVisitor}</SubmitButton></div>}
      </ActionForm>
    </section>
  );
}

/** A sentence with an address in it as code: `{example}` in the words is the code. */
function Example({ text, code }: { text: string; code: string }) {
  const [before, after = ""] = text.split("{example}");
  return (
    <>
      {before}
      <code>{code}</code>
      {after}
    </>
  );
}
