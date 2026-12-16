/**
 * A website's analytics words in both languages (D1026, in step 0.7's shape). Server code reads them as SITE_ANALYTICS_WORDS[lang]. Never
 * import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { siteAnalyticsEn, type SiteAnalyticsMessages } from "../admin-messages/site-analytics.en";
import { siteAnalyticsNb } from "../admin-messages/site-analytics.nb";

export const SITE_ANALYTICS_WORDS: Record<AdminLang, SiteAnalyticsMessages> = { en: siteAnalyticsEn, nb: siteAnalyticsNb };
