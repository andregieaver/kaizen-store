import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("next/navigation", () => ({ notFound: () => {}, permanentRedirect: () => {} }));
vi.mock("@/db/client", () => ({ db: () => ({}), readDb: () => ({}) }));

import { rememberSiteStore } from "@/lib/paths";
import { forgetStoreAddresses, rememberStoreAddress, type StoreAddress } from "@/lib/store-address";

import { locationIn } from "./redirect-resolve";

/**
 * Security review (wave 2 run 2): `permanentRedirect(locationIn(...))` puts the string in a `Location` header as it is. Node refuses a header value with a
 * character above U+00FF (ERR_INVALID_CHAR), so a stored manual target that holds one (the normal form is percent-DECODED, so a Greek, Cyrillic or Polish
 * handle is stored as letters) makes the market route answer 500 instead of 308. The header must be ASCII (percent-encoded).
 */
describe("the Location of a redirect in a market", () => {
  it.each(["/products/ζώνη", "/p/łódź", "/p/blåbær", "/p/x?q=æ#ø"])("is a valid header value for the target %s", (target) => {
    const location = locationIn("demo", "no", target);
    expect(/^[\x21-\x7e]*$/.test(location), location).toBe(true);
  });
});

/**
 * On a store's own host its main market has no path (kaizenaflow.com is `/`): a target of the front page, or of a part of it, must still be an address from
 * the root. It was ``, `#part` or `?q`: an empty `Location`, or one the browser read against the old address, and asked for that again (9 December 2026).
 */
describe("a redirect to the front page of a store on its own host", () => {
  // Kaizena Flow's own store: one country, so its main market has no segment, on its own host.
  const oneCountry: StoreAddress = { home: "no", marketless: true, languages: ["en"], currencies: [], keptLanguages: [], keptCurrencies: [], countries: ["no"] };

  afterEach(() => {
    rememberSiteStore("house", false);
    forgetStoreAddresses();
  });

  it.each([
    ["/", "/"],
    ["/#what-flow-does", "/#what-flow-does"],
    ["/?ref=old", "/?ref=old"],
    ["/about-us", "/about-us"],
  ])("goes from %s to %s", (target, expected) => {
    rememberSiteStore("house", true);
    rememberStoreAddress("house", oneCountry);
    expect(locationIn("house", "no", target)).toBe(expected);
  });

  it("keeps the store's path where it has one", () => {
    expect(locationIn("demo", "no", "/")).toBe("/s/demo/no");
    expect(locationIn("demo", "no", "/#top")).toBe("/s/demo/no#top");
  });
});
