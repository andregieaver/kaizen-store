// Kaizena Life's own pages (kaizenalife.com, the store *Kaizena Life*; docs/life-pages/site-map.md): the Flow kit's ink look
// (docs/site-pages/ink.ts and ink-rows.ts: the palette, Mona Sans, the windows, the rows) with Life's words and five languages.
//
// A page is written in English (en-GB, the store's own language) with every line passed through `t()`. Its translations live in a file
// beside its generator, `{page}.i18n.json`: one table per locale (nb-NO, da-DK, sv-SE, de-DE) from each English line to its translation, so
// the English is written and approved first and each language is added after it. `lifePage()` builds the page once in English and once in
// each language that has a table, each build from a fresh kit, so both share every id, and saves the differences as the builder's
// translation view would (`translationOf`). A language with a table must have every line; a table must hold no line the page no longer says.
//
// Colours keep Flow's meaning: Indigo is the assistant's (its marks, links), Saffron what waits for your yes. The main action is *Start free*:
// the app's sign-up, which the store forwards to app.kaizenalife.com (D922).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

import { RESERVED_STORE_PAGE_SLUGS, pageSlugProblem, type PageContent } from "../../src/lib/page-content";
import { findClaims } from "../../src/lib/claims";
import { cleanTranslations, translationOf, translationProgress } from "../../src/lib/page-translation";
import { SEAM } from "../site-pages/ink";
import { inkCss, inkPageDoc, inkSite, quiet, type Item, type WinPart } from "../site-pages/ink-rows";
import { checkPage, margin, pad } from "../site-pages/parts";

export { inkCss, inkPageDoc, quiet, type Item, type WinPart };

/** The languages a page is translated into, after its English. */
export const LOCALES = ["nb-NO", "da-DK", "sv-SE", "de-DE"] as const;
export type Locale = "en-GB" | (typeof LOCALES)[number];
const NAMES: Record<Locale, string> = { "en-GB": "English", "nb-NO": "Norwegian", "da-DK": "Danish", "sv-SE": "Swedish", "de-DE": "German" };

/**
 * The app's sign-up. Absolute, as the store's Sign in link is: the store writes a root-relative link with the visitor's market (`/no/sign-up`),
 * and only `/sign-up` itself is forwarded to the app today. When a market's app paths are forwarded too, this becomes `/sign-up`.
 */
export const START_HREF = "https://kaizenalife.com/sign-up";

let locale: Locale = "en-GB";
let table: Record<string, string> = {};
let missing = new Set<string>();
let said = new Set<string>();

/**
 * A line of the page in the language being built: the English as written, else its translation from the page's table. `{name}` in the line
 * is filled from `fill` after it is translated, so an amount or a name can differ by language without making the line another one.
 */
export function t(en: string, fill: Record<string, string> = {}): string {
  said.add(en);
  let out = en;
  if (locale !== "en-GB") {
    const v = table[en];
    if (v === undefined) missing.add(en);
    else out = v;
  }
  return out.replace(/\{(\w+)\}/g, (all, name: string) => fill[name] ?? all);
}

/** The language being built. */
export const lang = () => locale;

/**
 * An amount as the language writes it: euro on the English and German pages (the International market), kroner on the Norwegian, Danish and
 * Swedish ones. Both are given, so a window's figures stay round in each; they are an illustration, never a price.
 */
export function cash(euro: number, kroner: number): string {
  const n = (v: number, decimals: boolean, sep: string, group: string) => {
    const [whole, cents] = (decimals ? v.toFixed(2) : String(Math.round(v))).split(".");
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
    return cents ? `${grouped}${sep}${cents}` : grouped;
  };
  const hasCents = (v: number) => Math.round(v * 100) % 100 !== 0;
  switch (locale) {
    case "en-GB":
      return `€${n(euro, hasCents(euro), ".", ",")}`;
    case "de-DE":
      return `${n(euro, hasCents(euro), ",", ".")} €`;
    case "nb-NO":
      return `${n(kroner, false, ",", " ")} kr`;
    case "da-DK":
      return `${n(kroner, false, ",", ".")} kr.`;
    case "sv-SE":
      return `${n(kroner, false, ",", " ")} kr`;
  }
}

/** A page's translation tables, read from `{page}.i18n.json` beside its generator (none yet: English only). */
export function tablesOf(page: string): Partial<Record<Locale, Record<string, string>>> {
  const file = path.join(__dirname, `${page}.i18n.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Partial<Record<Locale, Record<string, string>>>) : {};
}

/** The ink kit with Life's own defaults: *Start free*, its questions' title, *Works with* and the assistant, the plans at the end. */
export function lifeSite(key: string) {
  const k = inkSite(`life/${key}`);
  const { id, named, words, headline, smallLink } = k;
  const start = () => ({ label: t("Start free"), href: START_HREF });
  type Action = { label?: string; href?: string };

  return {
    ...k,
    start,
    hero: (o: Parameters<typeof k.hero>[0]) => k.hero({ ...o, action: o.action ?? start() }),
    /** A window of the app, its side titled *Kaizena Life* (the app's own menu, the first item chosen). */
    win: (o: Parameters<typeof k.win>[0]) => k.win({ sideTitle: "Kaizena Life", ...o }),
    questions: (o: { title?: string; items: { q: string; a: { text: string; bold?: boolean; href?: string }[] }[] }) =>
      k.questions({ title: o.title ?? t(`Questions. ${quiet("Answered.")}`), items: o.items }),
    end: (o: { title: string; lead: { text: string; bold?: boolean }[]; action?: Action; link?: { text: string; href: string } }) =>
      k.end({ ...o, action: o.action ?? start(), link: o.link ?? { text: t("See the plans and prices"), href: "/plans" } }),
    /** *In every plan* or *In Plus*: the plan a part needs, linked to the plans (site-map.md, *Links between pages*). */
    plan: (which: "free" | "plus") => ({ text: which === "free" ? t("In every plan, Free included") : t("In Plus"), href: "/plans" }),
    /**
     * *Works with* (site-map.md, *Links between pages*): the two or three parts this one makes better, each linked; what the assistant does
     * here, linked to `/assistant`; and the way back up to every feature.
     */
    worksWith: (o: { title?: string; pairs: Item[]; assistant: string; up?: { text: string; href: string } }) => ({
      id: id(),
      type: "row",
      layout: "1",
      moreLines: [String(o.pairs.length + 1)],
      gap: 40,
      contentMax: 1200,
      style: pad(104, 24, 104),
      background: { type: "color", color: "#0c0d12" },
      border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
      at: { md: { gap: 32 }, sm: { gap: 28, contentMax: 440, style: pad(72, 20, 72) } },
      columns: [
        {
          id: id(),
          blocks: [
            headline(o.title ?? t(`Works with the rest of Kaizena Life. ${quiet("Each part makes the others better.")}`), { size: 40 }),
            smallLink(o.up?.text ?? t("See every feature"), o.up?.href ?? "/features", { style: margin(10, 0, 0, 0) }),
          ],
        },
        ...[...o.pairs, { icon: "sparkles", name: t("The assistant"), line: o.assistant, href: "/assistant", link: t("How the assistant works") }].map((p) => ({
          id: id(),
          border: { style: "solid", color: SEAM, width: { top: 1, left: 0, right: 0, bottom: 0 } },
          style: pad(24, 0, 0),
          blocks: [named(p.icon, p.name), words([{ text: p.line }], { size: 16, extra: { style: margin(-6, 0, 0, 0) } }), ...(p.href && p.link ? [smallLink(p.link, p.href)] : [])],
        })),
      ],
    }),
  };
}

export type LifeKit = ReturnType<typeof lifeSite>;

const idsOf = (page: unknown): string => JSON.stringify(page).match(/"id":"[^"]+"/g)?.join() ?? "";

/**
 * The page in English with a translation for each language that has a table, every build from a fresh kit so all share their ids. Throws
 * when a language lacks a line or a build makes other blocks.
 */
export function lifePage<P extends object>(key: string, build: (k: LifeKit) => P, tables = tablesOf(key)): P & { translations: Record<string, Record<string, unknown>> } {
  locale = "en-GB";
  table = {};
  said = new Set();
  const en = build(lifeSite(key));
  const translations: Record<string, Record<string, unknown>> = {};
  try {
    for (const loc of LOCALES) {
      const own = tables[loc];
      if (!own || Object.keys(own).length === 0) continue;
      locale = loc;
      table = own;
      missing = new Set();
      const other = build(lifeSite(key));
      if (missing.size > 0) throw new Error(`${key}: ${loc} has no translation for ${missing.size} lines, the first: ${[...missing][0]}`);
      if (idsOf(other) !== idsOf(en)) throw new Error(`${key}: the ${loc} build made other blocks than the English one.`);
      translations[loc] = translationOf(en as unknown as PageContent, other as unknown as PageContent);
    }
  } finally {
    locale = "en-GB";
    table = {};
  }
  return { ...en, translations };
}

/** The English lines the last English build said (for a table's check: no line the page no longer says). */
export const linesSaid = () => new Set(said);

type Built = { slug: string; seo: { title: string; description: string }; css?: string; translations?: Record<string, Record<string, unknown>> };

/**
 * The checks every Life page runs (as Flow's `inkChecks`): the editor's save, the page checker and the claims filter, the same page from the
 * next build, the CSS kept small; and for each language with a table, every text translated save the names that stay the same (`same`),
 * kept whole by the save, and no line in its table the page no longer says. The page is written to the temporary folder as `life-{name}`.
 */
export function lifeChecks(name: string, make: () => Built, o: { same?: Partial<Record<Locale, number>>; cssMax?: number } = {}) {
  it(`builds ${name} as the editor would save it`, () => {
    const page = make();
    const checked = checkPage(`life-${name}`, page);
    expect(checked.errors).toEqual([]);
    // A store's page: its address is checked against the store's reserved list (`/support` is free in a store, not on Kaizena Flow's site).
    expect(pageSlugProblem(page.slug, RESERVED_STORE_PAGE_SLUGS)).toBeNull();
    expect(checked.blocking).toBe(0);
    expect(checked.claims).toEqual([]);
    expect(checked.seo[0]).toBeLessThan(60);
    expect(checked.seo[1]).toBeLessThan(160);
    expect((checked.page as PageContent).css).toBe(page.css);
    expect(JSON.stringify(make())).toBe(JSON.stringify(page));
    expect(page.css ?? "").not.toContain("<");
    expect((page.css ?? "").length).toBeLessThan(o.cssMax ?? 8_000);
    expect(JSON.stringify(page)).not.toMatch(/"sideTitle":"Kaizena Flow"/);
  });

  it(`has every text of ${name} in each language it has a table for`, () => {
    make();
    const lines = linesSaid();
    const tables = tablesOf(name);
    const page = checkPage(`life-${name}`, make()).page as PageContent;
    for (const loc of LOCALES) {
      const own = tables[loc];
      if (!own || Object.keys(own).length === 0) continue;
      expect(Object.keys(own).filter((line) => !lines.has(line)), `${loc}: lines the page no longer says`).toEqual([]);
      const progress = translationProgress(page, loc);
      expect(progress.of - progress.done, `${loc}: texts left in English`).toBe(o.same?.[loc] ?? 0);
      const done = page.translations?.[loc] ?? {};
      expect(String(done["seo.title"]).length).toBeLessThan(60);
      expect(String(done["seo.description"]).length).toBeLessThan(160);
      const cleaned = cleanTranslations(page, [{ locale: loc, name: NAMES[loc] }]);
      expect(cleaned.ok && cleaned.content.translations?.[loc]).toEqual(done);
      expect(findClaims(JSON.stringify(done))).toEqual([]);
    }
  });
}
