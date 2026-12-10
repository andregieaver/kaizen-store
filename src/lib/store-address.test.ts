// @ts-expect-error Next bundles path-to-regexp, the router's own matcher, without types.
import { match } from "next/dist/compiled/path-to-regexp";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import type { LanguageRule } from "./language-rule";
import { localizationOf } from "./localization";
import { toMarket } from "./markets";
import { marketHome, marketPath } from "./paths";
import { STATIC_EXTENSIONS } from "./redirect-path";
import {
  MARKET_ROUTES,
  STORE_FILES,
  STORE_MATCHER,
  addressDecision,
  addressSegment,
  afterMarket,
  appAddressOf,
  forgetStoreAddresses,
  languageAtDoor,
  marketAtDoor,
  rememberStoreAddress,
  reservedChoiceSlugs,
  shortChoiceOf,
  storeAddressOf,
  storePathOf,
  type FrontDoor,
  type StoreAddress,
} from "./store-address";

const NO = toMarket({ code: "NO", currency: "NOK", defaultLocale: "nb-NO" });
const SE = toMarket({ code: "SE", currency: "SEK", defaultLocale: "sv-SE" });
const DK = toMarket({ code: "DK", currency: "DKK", defaultLocale: "da-DK" });
const EUR = { currency: "EUR", rate: 1, roundTo: 1 };
/** The country's own currency needs a rate for another to be shown. */
const NOK = { currency: "NOK", rate: 11.6, roundTo: 100 };

/** A store as `getStore()` reads it: countries kept and offered, languages and currencies chosen and switched on or off. */
function shape(options: {
  kept?: typeof NO[];
  countries?: boolean;
  locales?: string[];
  currencies?: (typeof EUR)[];
  languages?: boolean;
  currencyChoice?: boolean;
  rule?: LanguageRule;
  follows?: Record<string, string>;
  frontDoor?: FrontDoor;
} = {}): StoreAddress {
  const kept = options.kept ?? [NO];
  const markets = options.countries ? kept : kept.slice(0, 1);
  const localization = localizationOf(options.locales ?? [], options.currencies ?? [], markets, {
    kept,
    languages: options.languages ?? true,
    currencies: options.currencyChoice ?? true,
    rule: options.rule,
    currencyFollows: options.follows ? { chosen: options.follows } : null,
  });
  const address = storeAddressOf({ markets, keptMarkets: kept, allMarkets: kept, localization, frontDoor: options.frontDoor });
  if (!address) throw new Error("no address");
  return address;
}

const single = shape({ locales: ["nb-NO", "en-GB"], currencies: [EUR, NOK] });
const multi = shape({ kept: [NO, SE, DK], countries: true, locales: ["nb-NO", "en-GB"], currencies: [EUR, NOK] });

afterEach(() => forgetStoreAddresses());

describe("a store's address shape (D181)", () => {
  it("has no country while one country is offered: Several countries off, or one country kept", () => {
    expect(single).toMatchObject({ home: "no", marketless: true, languages: ["en"], currencies: ["eur"] });
    expect(shape({ kept: [NO, SE], countries: false }).marketless).toBe(true);
    expect(shape({ kept: [NO, SE], countries: false }).countries).toEqual(["no", "se"]);
    expect(multi.marketless).toBe(false);
    expect(shape({ kept: [SE], countries: true }).home).toBe("se");
  });

  it("keeps languages and currencies switched off apart from those offered", () => {
    const off = shape({ locales: ["nb-NO", "en-GB", "de-DE"], currencies: [EUR, NOK], languages: false, currencyChoice: false });
    expect(off.languages).toEqual([]);
    expect(off.currencies).toEqual([]);
    expect(off.keptLanguages).toEqual(["en", "de"]);
    expect(off.keptCurrencies).toEqual(["eur"]);
  });

  it("reads a short first part as a choice it offers or keeps, else as a page's address", () => {
    expect(shortChoiceOf(single, "en")).toBe("offered");
    expect(shortChoiceOf(single, "eur")).toBe("offered");
    expect(shortChoiceOf(single, "en-eur")).toBe("offered");
    const off = shape({ locales: ["nb-NO", "en-GB"], currencies: [EUR, NOK], languages: false });
    expect(shortChoiceOf(off, "en")).toBe("kept");
    expect(shortChoiceOf(off, "en-eur")).toBe("kept");
    expect(shortChoiceOf(off, "eur")).toBe("offered");
    for (const page of ["om", "om-oss", "faq", "de", "usd", "home", "p", ""]) expect(shortChoiceOf(single, page), page).toBeNull();
  });

  it("reserves the choices it keeps as page addresses", () => {
    expect(reservedChoiceSlugs(single).sort()).toEqual(["en", "en-eur", "eur"]);
    expect(reservedChoiceSlugs(null)).toEqual([]);
  });
});

describe("links to a store's pages (marketPath)", () => {
  it("leave the country out for a store that sells in one, and keep it otherwise", () => {
    expect(addressSegment(single, "no")).toBe("");
    expect(addressSegment(single, "no-en")).toBe("en");
    expect(addressSegment(single, "no-eur")).toBe("eur");
    expect(addressSegment(single, "no-en-eur")).toBe("en-eur");
    // Another country, a view neither offered nor kept, an A/B version: as they are (the route moves them).
    expect(addressSegment(single, "se")).toBe("se");
    expect(addressSegment(single, "no-de")).toBe("no-de");
    expect(addressSegment(single, "no~aaaaaaaab")).toBe("no~aaaaaaaab");
    expect(addressSegment(multi, "no")).toBe("no");
    expect(addressSegment(null, "no-en")).toBe("no-en");
  });

  it("follow the shape `getStore()` last read, and have the country for a store not read yet", () => {
    expect(marketPath("kaiza", "no", "/home")).toBe("/s/kaiza/no/home");
    rememberStoreAddress("kaiza", single);
    expect(marketPath("kaiza", "no", "/home")).toBe("/s/kaiza/home");
    expect(marketPath("kaiza", "no-en", "/cart")).toBe("/s/kaiza/en/cart");
    expect(marketPath("kaiza", "no")).toBe("/s/kaiza");
    expect(marketHome("kaiza", "no")).toBe("/s/kaiza");
    // The caller's own knowledge of the shape wins (the proxy's facts).
    expect(marketPath("kaiza", "no", "/home", multi)).toBe("/s/kaiza/no/home");
    expect(marketPath("kaiza", "no", "/home", null)).toBe("/s/kaiza/no/home");
    rememberStoreAddress("kaiza", multi);
    expect(marketPath("kaiza", "no", "/home")).toBe("/s/kaiza/no/home");
  });

  it("are empty for the front page on the store's own host, which marketHome() makes `/`", () => {
    const before = process.env.NEXT_PUBLIC_STORE_DOMAIN;
    process.env.NEXT_PUBLIC_STORE_DOMAIN = "kaizenstores.com";
    try {
      rememberStoreAddress("kaiza", single);
      expect(marketPath("kaiza", "no")).toBe("");
      expect(marketHome("kaiza", "no")).toBe("/");
      expect(marketPath("kaiza", "no", "/home")).toBe("/home");
      expect(marketPath("kaiza", "no-en")).toBe("/en");
    } finally {
      if (before === undefined) delete process.env.NEXT_PUBLIC_STORE_DOMAIN;
      else process.env.NEXT_PUBLIC_STORE_DOMAIN = before;
    }
  });
});

describe("where a request for a store's page goes (addressDecision)", () => {
  const at = (pathname: string, host: string | null = null) => {
    const request = storePathOf(pathname, host);
    if (!request) throw new Error(pathname);
    return request;
  };

  it("serves a store that sells in one country without its country, on Kaizena Flow's address and its own host", () => {
    expect(addressDecision(at("/s/kaiza"), single)).toEqual({ rewrite: "/s/kaiza/no" });
    expect(addressDecision(at("/s/kaiza/home"), single)).toEqual({ rewrite: "/s/kaiza/no/home" });
    expect(addressDecision(at("/s/kaiza/p/kopp"), single)).toEqual({ rewrite: "/s/kaiza/no/p/kopp" });
    expect(addressDecision(at("/s/kaiza/cart"), single)).toEqual({ rewrite: "/s/kaiza/no/cart" });
    // A private store's landing page names its market itself (D339): served as written, in a store of one country or several.
    expect(addressDecision(at("/s/kaiza/private/no"), single)).toBeNull();
    expect(addressDecision(at("/private/no", "kaiza"), single)).toBeNull();
    expect(addressDecision(at("/s/kaiza/private/se"), multi)).toBeNull();
    expect(addressDecision(at("/s/kaiza/en/home"), single)).toEqual({ rewrite: "/s/kaiza/no-en/home" });
    expect(addressDecision(at("/s/kaiza/en-eur"), single)).toEqual({ rewrite: "/s/kaiza/no-en-eur" });
    expect(addressDecision(at("/s/kaiza/eur/checkout"), single)).toEqual({ rewrite: "/s/kaiza/no-eur/checkout" });
    expect(addressDecision(at("/", "kaiza"), single)).toEqual({ rewrite: "/no" });
    expect(addressDecision(at("/home", "kaiza"), single)).toEqual({ rewrite: "/no/home" });
    expect(addressDecision(at("/en/home", "kaiza"), single)).toEqual({ rewrite: "/no-en/home" });
    // An old shop's address and a page whose address has a market's shape are its own country's pages.
    expect(addressDecision(at("/collections/shoes", "kaiza"), single)).toEqual({ rewrite: "/no/collections/shoes" });
    expect(addressDecision(at("/s/kaiza/om-oss"), single)).toEqual({ rewrite: "/s/kaiza/no/om-oss" });
    expect(addressDecision(at("/s/kaiza/no-way"), single)).toEqual({ rewrite: "/s/kaiza/no/no-way" });
    expect(addressDecision(at("/s/kaiza/de/x"), single)).toEqual({ rewrite: "/s/kaiza/no/de/x" });
  });

  it("moves its old addresses with the country to the short ones, keeping the rest of the path", () => {
    expect(addressDecision(at("/s/kaiza/no"), single)).toEqual({ redirect: "/s/kaiza" });
    expect(addressDecision(at("/s/kaiza/no/home"), single)).toEqual({ redirect: "/s/kaiza/home" });
    expect(addressDecision(at("/s/kaiza/NO/p/kopp"), single)).toEqual({ redirect: "/s/kaiza/p/kopp" });
    expect(addressDecision(at("/s/kaiza/no-en/home"), single)).toEqual({ redirect: "/s/kaiza/en/home" });
    expect(addressDecision(at("/s/kaiza/no-en-eur/cart"), single)).toEqual({ redirect: "/s/kaiza/en-eur/cart" });
    expect(addressDecision(at("/no", "kaiza"), single)).toEqual({ redirect: "/" });
    expect(addressDecision(at("/no/home", "kaiza"), single)).toEqual({ redirect: "/home" });
  });

  it("leaves another country it had, and a view it keeps but no longer offers, to the route that moves them", () => {
    const kept = shape({ kept: [NO, SE], countries: false, locales: ["nb-NO", "en-GB"], languages: false });
    expect(addressDecision(at("/s/kaiza/se/home"), kept)).toBeNull();
    expect(addressDecision(at("/s/kaiza/no-en/home"), kept)).toBeNull();
    expect(addressDecision(at("/s/kaiza/en/home"), kept)).toEqual({ rewrite: "/s/kaiza/no-en/home" });
  });

  it("serves a store that sells in several countries as it is, and moves a short address back to the long one", () => {
    for (const path of ["/s/demo/no", "/s/demo/no/home", "/s/demo/se-en/p/x", "/s/demo", "/s/demo/dk-en"]) expect(addressDecision(at(path), multi), path).toBeNull();
    expect(addressDecision(at("/s/demo/en/home"), multi)).toEqual({ redirect: "/s/demo/no-en/home" });
    expect(addressDecision(at("/eur/cart", "demo"), multi)).toEqual({ redirect: "/no-eur/cart" });
    expect(addressDecision(at("/s/demo/home"), multi)).toEqual({ marketless: { path: "/home", first: "home" } });
    expect(addressDecision(at("/p/kopp", "demo"), multi)).toEqual({ marketless: { path: "/p/kopp", first: "p" } });
  });

  it("knows no store without a shape, and no request that is not a store's page", () => {
    expect(addressDecision(at("/s/kaiza/home"), null)).toBeNull();
    expect(storePathOf("/home", null)).toBeNull();
    expect(storePathOf("/api/health", "kaiza")).toBeNull();
    expect(storePathOf("/admin/x", "kaiza")).toBeNull();
    expect(storePathOf("/s/Bad_Slug/x", null)).toBeNull();
  });
});

describe("the parts after the market, on any shape of address", () => {
  it("reads the short and the long form alike", () => {
    expect(afterMarket(["p", "x"], single)).toEqual({ market: "no", rest: ["p", "x"] });
    expect(afterMarket(["en", "p", "x"], single)).toEqual({ market: "no-en", rest: ["p", "x"] });
    expect(afterMarket(["no", "p", "x"], single)).toEqual({ market: "no", rest: ["p", "x"] });
    expect(afterMarket([], single)).toEqual({ market: "no", rest: [] });
    expect(afterMarket(["se-en", "cart"], multi)).toEqual({ market: "se-en", rest: ["cart"] });
    expect(afterMarket(["cart"], multi)).toEqual({ market: null, rest: ["cart"] });
  });
});

describe("the store's own app's paths (D922)", () => {
  const apps = [{ origin: "https://app.example.com", paths: ["/sign-up", "/sign-in"] }];

  it("sends an app's path to the app, with its query", () => {
    expect(appAddressOf(apps, "/sign-up", "?plan=plus", multi)).toBe("https://app.example.com/sign-up?plan=plus");
    expect(appAddressOf(apps, "/sign-in/reset", "", multi)).toBe("https://app.example.com/sign-in/reset");
  });

  it("takes the market off an app's path, as a market's page links to it", () => {
    expect(appAddressOf(apps, "/se/sign-up", "", multi)).toBe("https://app.example.com/sign-up");
    expect(appAddressOf(apps, "/se-en/Sign-Up", "?a=1", multi)).toBe("https://app.example.com/Sign-Up?a=1");
    expect(appAddressOf(apps, "/en/sign-up", "", single)).toBe("https://app.example.com/sign-up");
  });

  it("leaves the store's own pages, and a market alone, to the store", () => {
    expect(appAddressOf(apps, "/se/plans", "", multi)).toBeNull();
    expect(appAddressOf(apps, "/se", "", multi)).toBeNull();
    expect(appAddressOf(apps, "/sign-upx", "", multi)).toBeNull();
    expect(appAddressOf(apps, "/plans/sign-up", "", multi)).toBeNull();
  });
});

describe("the proxy's store matcher", () => {
  const matched = (pathname: string): boolean => Boolean(match(STORE_MATCHER.source)(pathname));

  it("runs for every store page, short or long, on Kaizena Flow's address and a store's host", () => {
    for (const path of ["/", "/home", "/en/home", "/eur", "/no", "/no/p/lamp", "/no-en/cart", "/cart", "/s/kaiza", "/s/kaiza/", "/s/kaiza/home", "/s/kaiza/no/p/x", "/collections/shoes", "/pages/page.html", "/old.php", "/om-oss"]) {
      expect(matched(path), path).toBe(true);
    }
  });

  it("leaves Next.js's files, the API, the admin, shared files and static files alone", () => {
    for (const path of ["/_next/static/chunks/a.js", "/_next/image", "/api/health", "/admin/demo/pages", "/demo/x", "/kaizen/favicon.ico", "/favicon.ico", "/robots.txt", "/s/kaiza/store-sitemap.xml", "/s/kaiza/llms.txt", "/images/logo.PNG", "/files/a.pdf"]) {
      expect(matched(path), path).toBe(false);
    }
    for (const ext of STATIC_EXTENSIONS) expect(STORE_MATCHER.source, ext).toContain(ext);
  });

  it("is written out in the proxy, a plain source with no capturing group beyond Next's own", () => {
    expect(readFileSync(join(process.cwd(), "src/proxy.ts"), "utf8")).toContain(JSON.stringify(STORE_MATCHER.source));
    expect(STORE_MATCHER.source.startsWith("/(")).toBe(true);
    expect(/\((?!\?)/.exec(STORE_MATCHER.source.slice(2))).toBeNull();
  });
});

describe("the store's own files beside its markets", () => {
  const matched = (pathname: string): boolean => Boolean(match(STORE_MATCHER.source)(pathname));
  /** The addresses of the routes at the root of a store's pages (`src/app/s/[store]/`), outside its markets and its front door. */
  function rootRoutes(dir = join(process.cwd(), "src/app/s/[store]"), at = ""): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      if (!statSync(full).isDirectory()) return /^route\.tsx?$/.test(name) ? [at] : [];
      if (at === "" && (name.startsWith("[") || name.startsWith("(") || name === "private")) return [];
      return rootRoutes(full, `${at}/${name}`);
    });
  }

  it("are left to their routes by the proxy on both shapes of address, so a store of one country or several serves them as they are", () => {
    const routes = rootRoutes();
    expect(routes).toEqual(expect.arrayContaining(["/.well-known/ucp", "/agents.md", "/llms.txt"]));
    for (const path of routes) {
      for (const [pathname, host] of [[`/s/kaiza${path}`, null], [path, "kaiza"]] as const) {
        const request = matched(pathname) ? storePathOf(pathname, host) : null;
        expect(request, `${pathname} on ${host ?? "Kaizena Flow's host"}`).toBeNull();
      }
    }
    expect(STORE_FILES.every((file) => routes.some((path) => path.split("/")[1] === file))).toBe(true);
  });

  it("are never moved into a market (D181) nor taken for a store's pages, while the pages beside them still are", () => {
    expect(storePathOf("/s/kaiza/.well-known/ucp", null)).toBeNull();
    expect(storePathOf("/.well-known/ucp", "kaiza")).toBeNull();
    expect(storePathOf("/s/kaiza/agents.md", null)).toBeNull();
    expect(storePathOf("/agents.md", "kaiza")).toBeNull();
    expect(addressDecision(storePathOf("/s/kaiza/agents", null)!, single)).toEqual({ rewrite: "/s/kaiza/no/agents" });
    expect(addressDecision(storePathOf("/well-known", "kaiza")!, single)).toEqual({ rewrite: "/no/well-known" });
  });
});

describe("the market's routes", () => {
  it("are the folders of the market route", () => {
    const dir = join(process.cwd(), "src/app/s/[store]/[market]/(shop)");
    const folders = readdirSync(dir).filter((name) => statSync(join(dir, name)).isDirectory() && /^[a-z]/.test(name));
    expect([...MARKET_ROUTES].sort()).toEqual(folders.sort());
  });
});

describe("a store in several countries may open its main country (D918)", () => {
  const several = (rule: LanguageRule, frontDoor: FrontDoor = "main", follows?: Record<string, string>) =>
    shape({ kept: [NO, SE], countries: true, locales: ["nb-NO", "en-GB", "sv-SE"], currencies: [EUR, NOK], rule, frontDoor, follows });

  it("sends every visitor to its main country, wherever they are, in the language the store's rule picks for them", () => {
    expect(marketAtDoor(several("browser"), { country: "SE", acceptLanguage: "en-GB,en;q=0.9" })).toBe("no-en");
    expect(marketAtDoor(several("browser"), { country: "SE", acceptLanguage: "nb-NO" })).toBe("no");
    expect(marketAtDoor(several("browser"), { country: "DE", acceptLanguage: "de-DE" })).toBe("no");
    // The language may follow where they are, as the store chose; the country never does.
    expect(marketAtDoor(several("location"), { country: "SE", acceptLanguage: "en" })).toBe("no-sv");
    expect(marketAtDoor(several("browser", "main", { en: "EUR" }), { acceptLanguage: "en" })).toBe("no-en-eur");
  });

  it("sends a crawler to the country's own view, and leaves the chooser and a store in one country alone", () => {
    expect(marketAtDoor(several("browser"), null)).toBe("no");
    expect(marketAtDoor(several("browser", "chooser"), { acceptLanguage: "en" })).toBeNull();
    expect(marketAtDoor(shape({ locales: ["nb-NO", "en-GB"], rule: "browser", frontDoor: "main" }), { acceptLanguage: "en" })).toBeNull();
    expect(shape({ frontDoor: "main" }).opensMain).toBeUndefined();
  });
});

describe("a one-country store's front door chooses a visitor's language (D479)", () => {
  const browser = shape({ locales: ["nb-NO", "en-GB", "sv-SE"], currencies: [EUR, NOK], rule: "browser" });

  it("sends a visitor to the language their browser asks for, and leaves its own as it is", () => {
    expect(languageAtDoor(browser, { acceptLanguage: "en-US,en;q=0.9" })).toBe("en");
    expect(languageAtDoor(browser, { acceptLanguage: "nb-NO" })).toBeNull();
    expect(languageAtDoor(browser, { acceptLanguage: "de-DE" })).toBeNull();
  });

  it("follows where the visitor is, or their browser over it", () => {
    const location = shape({ locales: ["nb-NO", "en-GB", "sv-SE"], rule: "location" });
    expect(languageAtDoor(location, { country: "SE", acceptLanguage: "en" })).toBe("sv");
    const both = shape({ locales: ["nb-NO", "en-GB", "sv-SE"], rule: "location-browser" });
    expect(languageAtDoor(both, { country: "SE", acceptLanguage: "en" })).toBe("en");
    expect(languageAtDoor(both, { country: "SE", acceptLanguage: "fr" })).toBe("sv");
  });

  it("decides nothing with the country's own rule but the visitor's own choice", () => {
    const own = shape({ locales: ["nb-NO", "en-GB"] });
    expect(own.door?.rule).toBe("own");
    expect(languageAtDoor(own, { country: "GB", acceptLanguage: "en" })).toBeNull();
    expect(languageAtDoor(own, { remembered: "en" })).toBe("en");
    expect(languageAtDoor(browser, { acceptLanguage: "en", remembered: "nb" })).toBeNull();
  });

  it("takes the language's currency with it while the currency follows the language", () => {
    const follows = shape({ locales: ["nb-NO", "en-IE"], currencies: [EUR, NOK], rule: "browser", follows: {} });
    expect(follows.door?.currencies).toEqual({ en: "eur" });
    expect(languageAtDoor(follows, { acceptLanguage: "en" })).toBe("en-eur");
    expect(languageAtDoor(follows, { acceptLanguage: "nb" })).toBeNull();
    // Norwegian in euro by the owner's choice: only the currency changes.
    const ownInEuro = shape({ locales: ["nb-NO", "en-GB"], currencies: [EUR, NOK], rule: "browser", follows: { nb: "EUR" } });
    expect(languageAtDoor(ownInEuro, { acceptLanguage: "nb" })).toBe("eur");
    // A currency the country cannot be shown in (no rate for its own) stays out.
    const noRate = shape({ locales: ["nb-NO", "en-IE"], currencies: [EUR], rule: "browser", follows: {} });
    expect(languageAtDoor(noRate, { acceptLanguage: "en" })).toBe("en");
  });

  it("is never the front door of a store in several countries, nor one with Several languages off", () => {
    expect(languageAtDoor(shape({ kept: [NO, SE], countries: true, locales: ["nb-NO", "en-GB"], rule: "browser" }), { acceptLanguage: "en" })).toBeNull();
    expect(languageAtDoor(shape({ locales: ["nb-NO", "en-GB"], rule: "browser", languages: false }), { acceptLanguage: "en" })).toBeNull();
  });
});

describe("a store whose address opens its international market (D926 step 4)", () => {
  const XI = toMarket({ code: "XI", currency: "EUR", defaultLocale: "en-GB" });
  const life = shape({ kept: [NO, SE, XI], countries: true, locales: ["nb-NO", "en-GB", "sv-SE"], currencies: [EUR, NOK], frontDoor: "international" });
  const own = (parts: string[]) => ({ store: "life", hostBased: true, parts });
  const kaizen = (parts: string[]) => ({ store: "life", hostBased: false, parts });

  it("opens it only while the store sells in it beside a country", () => {
    expect(life.opensInternational).toBe(true);
    expect(life.opensMain).toBeUndefined();
    expect(shape({ kept: [NO, SE], countries: true, frontDoor: "international" }).opensInternational).toBeUndefined();
    expect(shape({ kept: [NO, XI], countries: false, frontDoor: "international" }).opensInternational).toBeUndefined();
  });

  it("serves its root and every address without a country from the international market, on the store's host and on Kaizen's address", () => {
    expect(addressDecision(own([]), life)).toEqual({ rewrite: "/xi" });
    expect(addressDecision(own(["plans"]), life)).toEqual({ rewrite: "/xi/plans" });
    expect(addressDecision(own(["p", "family-plan"]), life)).toEqual({ rewrite: "/xi/p/family-plan" });
    expect(addressDecision(kaizen([]), life)).toEqual({ rewrite: "/s/life/xi" });
    expect(addressDecision(kaizen(["cart"]), life)).toEqual({ rewrite: "/s/life/xi/cart" });
  });

  it("keeps its countries' addresses, moves the international market's long address to the short one, and an old choice to its country", () => {
    expect(addressDecision(own(["no"]), life)).toBeNull();
    expect(addressDecision(own(["se", "plans"]), life)).toBeNull();
    expect(addressDecision(own(["no-en", "plans"]), life)).toBeNull();
    expect(addressDecision(own(["xi", "plans"]), life)).toEqual({ redirect: "/plans" });
    expect(addressDecision(own(["xi"]), life)).toEqual({ redirect: "/" });
    expect(addressDecision(own(["en", "plans"]), life)).toEqual({ redirect: "/no-en/plans" });
  });

  it("serves its other countries in its own country's language and currency, which are choices there (/xi-nb was a 404)", () => {
    expect(addressDecision(own(["xi-nb"]), life)).toBeNull();
    expect(addressDecision(own(["xi-nb", "plans"]), life)).toBeNull();
    expect(addressDecision(own(["se-nb", "plans"]), life)).toBeNull();
    expect(addressDecision(own(["xi-nok"]), life)).toBeNull();
    expect(addressDecision(own(["xi-nb-nok", "plans"]), life)).toBeNull();
    expect(addressDecision(own(["xi-fi", "plans"]), life)).toEqual({ rewrite: "/xi/xi-fi/plans" });
    expect(afterMarket(["se-nb", "cart"], life)).toEqual({ market: "se-nb", rest: ["cart"] });
  });

  it("writes the international market's links without its code, and its countries' with theirs", () => {
    expect(addressSegment(life, "xi")).toBe("");
    expect(addressSegment(life, "no")).toBe("no");
    expect(addressSegment(life, "se")).toBe("se");
    rememberStoreAddress("life", life);
    expect(marketPath("life", "xi", "/plans")).toBe("/s/life/plans");
    expect(marketPath("life", "no", "/plans")).toBe("/s/life/no/plans");
  });

  it("sends nobody anywhere at the door: the root is served, never moved", () => {
    expect(marketAtDoor(life, { acceptLanguage: "nb" })).toBeNull();
    expect(languageAtDoor(life, { acceptLanguage: "nb" })).toBeNull();
  });
});
