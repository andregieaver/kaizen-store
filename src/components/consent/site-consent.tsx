import type { ConsentExtra, OptionalCategory, TrackingSettings } from "@/lib/cookie-consent";
import { allowedCode, CODE_PLACES, type CustomCode } from "@/lib/custom-code";
import { ConsentManager, FirstVisitKeeper, StoreCustomCode } from "@/components/lazy/extras";
import { t } from "@/lib/i18n";
import { siteCookies } from "@/server/site-cookies";
import { siteFacts } from "@/server/site-facts";

import type { ConsentTexts } from "./consent-manager";

/**
 * The consent widget's words in a language (D58). While heatmaps run (the `heat` extra, D656) the statistics text names them; while the site
 * asks about recordings, the banner's first screen carries a sentence about them of its own.
 */
export function consentTexts(lang: string, locale: string, categories: OptionalCategory[], extras: readonly ConsentExtra[] = []): ConsentTexts {
  const m = t(lang);
  const heat = extras.includes("heat");
  const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(
    categories.map((c) => m.consentCategories[c].name.toLowerCase()),
  );
  return {
    title: m.consentTitle,
    text: m.consentText(list),
    acceptAll: m.acceptAll,
    rejectAll: m.rejectAll,
    choose: m.chooseCookies,
    save: m.saveChoices,
    settings: m.cookieSettings,
    alwaysOn: m.alwaysOn,
    cookiePage: m.cookies,
    categories: heat ? { ...m.consentCategories, statistics: { ...m.consentCategories.statistics, text: m.consentStatisticsHeat } } : m.consentCategories,
    recordingNotice: categories.includes("recordings") ? m.consentRecordingNotice : null,
  };
}

/**
 * A site's cookie consent (D58): Kaizen's (`storeId` null) or a store's,
 * asking only about the optional categories its tools, its scan's findings
 * and the owner's own code (D61) use. With none, it shows nothing:
 * necessary cookies need no consent. The owner's code marked necessary is
 * added regardless; the rest as the visitor allows.
 */
export async function SiteConsent({
  storeId,
  tracking,
  code = {},
  lang,
  locale,
  cookiePage,
}: {
  storeId: string | null;
  tracking: TrackingSettings;
  /** What `liveCustomCode()` gives: none where it is not added. */
  code?: CustomCode;
  lang: string;
  locale: string;
  cookiePage: string;
}) {
  const { categories, extras } = await siteCookies(storeId, tracking, code);
  // A page that asks about a first visit (D933): its keeper, which writes nothing without consent to preferences (cached, as siteCookies read).
  const firstVisit = categories.includes("preferences") && (await siteFacts(storeId)).firstVisit;
  const necessary = Object.fromEntries(allowedCode(code, null).map((place) => [place, code[place]])) as CustomCode;
  const optional = Object.fromEntries(
    CODE_PLACES.filter((place) => code[place] && !(place in necessary)).map((place) => [place, code[place]]),
  ) as CustomCode;
  return (
    <>
      {Object.keys(necessary).length > 0 && <StoreCustomCode code={necessary} />}
      {firstVisit && <FirstVisitKeeper storeId={storeId} />}
      {categories.length > 0 && (
        <ConsentManager
          storeId={storeId}
          tracking={tracking}
          code={optional}
          categories={categories}
          extras={extras}
          texts={consentTexts(lang, locale, categories, extras)}
          cookiePage={cookiePage}
        />
      )}
    </>
  );
}
