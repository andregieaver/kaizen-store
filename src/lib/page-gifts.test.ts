import { describe, expect, it } from "vitest";

import { GIFT_COOKIE_KEEP, GIFT_DEFAULT_DAYS, giftCookieName, giftDays, giftPath, giftTokensOf, isGiftToken, withGiftToken } from "./page-gifts";

const token = (n: number) => `gf_${String(n).padStart(43, "a")}`;

describe("gift links (D992)", () => {
  it("knows a gift token by its shape", () => {
    expect(isGiftToken(token(1))).toBe(true);
    expect(isGiftToken(`pv_${"a".repeat(43)}`)).toBe(false);
    expect(isGiftToken("gf_short")).toBe(false);
    expect(isGiftToken(`gf_${"a".repeat(42)}.`)).toBe(false);
    expect(isGiftToken(null)).toBe(false);
  });

  it("names a cookie for each site", () => {
    expect(giftCookieName("0b6f1c9e-3f43-4d4e-9d5a-1c2b3d4e5f60")).toBe("kaizen_gift_0b6f1c9e-3f43-4d4e-9d5a-1c2b3d4e5f60");
    expect(giftCookieName(null)).toBe("kaizen_gift_kaizen");
  });

  it("keeps the newest tokens, once each, and drops anything else", () => {
    expect(giftTokensOf(undefined)).toEqual([]);
    expect(giftTokensOf(`${token(1)}.junk.${token(2)}.${token(1)}`)).toEqual([token(1), token(2)]);
    let value: string | undefined;
    for (let n = 1; n <= GIFT_COOKIE_KEEP + 2; n++) value = withGiftToken(value, token(n));
    expect(giftTokensOf(value)).toEqual([3, 4, 5, 6, 7].map(token));
    // Followed again, a token moves to the end instead of being kept twice.
    expect(giftTokensOf(withGiftToken(value, token(3)))).toEqual([4, 5, 6, 7, 3].map(token));
  });

  it("opens through the unlock route, and takes only the days offered", () => {
    expect(giftPath(token(1))).toBe(`/api/unlock?gift=${token(1)}`);
    expect(giftDays(7)).toBe(7);
    expect(giftDays("365")).toBe(365);
    expect(giftDays(12)).toBe(GIFT_DEFAULT_DAYS);
    expect(giftDays(undefined)).toBe(GIFT_DEFAULT_DAYS);
  });
});
