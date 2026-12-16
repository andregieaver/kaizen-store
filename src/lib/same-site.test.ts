import { describe, expect, it } from "vitest";

import { sameSite } from "./same-site";

const request = (headers: Record<string, string>) => new Request("https://shop.example/api/courses/done", { method: "POST", headers: { host: "shop.example", ...headers } });

describe("a request from the site's own pages", () => {
  it("is this host's Origin, or no Origin that does not say it is another site's", () => {
    expect(sameSite(request({ origin: "https://shop.example" }))).toBe(true);
    expect(sameSite(request({ origin: "https://evil.example" }))).toBe(false);
    expect(sameSite(request({}))).toBe(true);
    expect(sameSite(request({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameSite(request({ origin: "https://shop.example", "x-forwarded-host": "other.example" }))).toBe(false);
  });

  it("takes a null Origin (a no-referrer page's form, D1019) only when the browser says it is the same origin", () => {
    expect(sameSite(request({ origin: "null", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(sameSite(request({ origin: "null", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameSite(request({ origin: "null", "sec-fetch-site": "same-site" }))).toBe(false);
    expect(sameSite(request({ origin: "null" }))).toBe(false);
  });
});
